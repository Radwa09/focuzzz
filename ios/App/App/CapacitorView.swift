import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        FocuzzzController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

private final class FocuzzzController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AuthBrowserPlugin())
    }
}

@objc(AuthBrowserPlugin)
public final class AuthBrowserPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AuthBrowserPlugin"
    public let jsName = "AuthBrowser"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)]

    @objc public func open(_ call: CAPPluginCall) {
        guard let raw = call.getString("url"),
              let parts = URLComponents(string: raw), parts.scheme == "https",
              parts.host?.hasSuffix(".supabase.co") == true,
              parts.user == nil, parts.password == nil, parts.port == nil,
              parts.path == "/auth/v1/authorize",
              parts.queryItems?.first(where: { $0.name == "provider" })?.value == "google",
              parts.queryItems?.first(where: { $0.name == "redirect_to" })?.value == "app.focuzzz.mobile://auth/callback",
              let url = parts.url else {
            call.reject("Invalid sign-in URL")
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url) { opened in
                if opened { call.resolve() } else { call.reject("Browser unavailable") }
            }
        }
    }
}
