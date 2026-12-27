// Run against a disposable database from the shared web project's integration harness.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const migration=await readFile(new URL('../supabase/mobile_consistency.sql',import.meta.url),'utf8');
const {createDatabase}=await import(pathToFileURL(resolve('tests/integration/harness.mjs')));
const {db,asUser,alice,bob}=await createDatabase();
let roomId;
const task=crypto.randomUUID(), session=crypto.randomUUID();
try {
  // Extra columns and policies already present on the shared Supabase instance.
  await db.exec(`
    alter table profiles add column if not exists is_admin boolean default false;
    alter table tasks add column if not exists updated_at timestamptz default now(), add column if not exists completed boolean,
      add column if not exists is_completed boolean,add column if not exists tag text,add column if not exists target_minutes int,
      add column if not exists skill text,add column if not exists lesson_id text,add column if not exists youtube_url text;
    alter table study_sessions add column if not exists duration_minutes int,add column if not exists duration_seconds int,
      add column if not exists task_title text,add column if not exists source text,add column if not exists completed_at timestamptz;
    create table courses(id text primary key,user_id uuid,title text);
    grant insert,update,delete on friendships to authenticated;
    create policy friend_mobile on friendships for all to authenticated
      using(auth.uid() in (user_low_id,user_high_id)) with check(auth.uid() in (user_low_id,user_high_id));
  `);
  await db.exec(migration);
  const save=(tx,user,body)=>tx.query('select mobile_save_task($1,$2,$3)',[user,task,body]);
  await asUser(alice,async tx=>{
    await save(tx,alice,{title:'Math',min:25});
    await save(tx,alice,{title:'Math',done:true});
    assert.equal((await tx.query('select state from tasks')).rows[0].state,'completed');
    for(let i=0;i<2;i++) await tx.query("select mobile_record_focus($1,$2,1500,now(),'Math',$3)",[alice,session,task]);
    await save(tx,alice,null);
    assert.equal((await tx.query('select count(*)::int n from focus_intervals')).rows[0].n,1);
    assert.equal((await tx.query('select archived_at is not null as archived from tasks')).rows[0].archived,true);
    await save(tx,alice,{title:'Undo'});
    await tx.query('select update_daily_goal(3600)');
    await tx.query("insert into friendships(user_low_id,user_high_id,requested_by,state) values($1,$2,$1,'pending')",[alice,bob]);
    assert.equal((await tx.query("update friendships set state='accepted' returning id")).rows.length,0);
    const room=(await tx.query("select create_study_room('Test Room') as data")).rows[0].data;
    roomId=room.roomId;
  });
  await assert.rejects(asUser(bob,tx=>tx.query("select mobile_record_focus($1,$2,1500,now(),'Other',null)",[alice,session])),{code:'42501'});
  await assert.rejects(asUser(bob,tx=>tx.query("select mobile_record_focus($1,$2,1500,now(),'Other',null)",[bob,session])),{code:'42501'});
  await assert.rejects(asUser(bob,tx=>save(tx,bob,{title:'Wrong user'})),{code:'42501'});
  await assert.rejects(asUser(bob,tx=>save(tx,alice,{title:'Account switched'})),{code:'42501'});
  await asUser(bob,async tx=>{
    assert.equal((await tx.query("update friendships set state='accepted',accepted_at=now() returning id")).rows.length,1);
    await tx.query("select room_application($1,'request')",[roomId]);
    assert.deepEqual((await tx.query('select mobile_room_requests() as data')).rows[0].data,[]);
  });
  await asUser(alice,async tx=>{
    assert.equal((await tx.query('select mobile_room_requests() as data')).rows[0].data[0].requesterId,bob);
    await tx.query("select room_application($1,'accept',$2)",[roomId,bob]);
  });
  await asUser(bob,tx=>tx.query("select post_room_message($1,'Hello')",[roomId]));
  console.log('PASS shared web schema, two accounts, focus retries, archive, goal, friendship, room requests and chat');
} finally {await db.close()}
