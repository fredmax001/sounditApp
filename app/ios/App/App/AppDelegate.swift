import UIKit
import WebKit
import Photos
import Capacitor

@objc(SoundItMediaPlugin)
public class SoundItMediaPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SoundItMediaPlugin"
    public let jsName = "SoundItMedia"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "saveToPhotos", returnType: CAPPluginReturnPromise)
    ]

    private func resolveImage(from call: CAPPluginCall, completion: @escaping (UIImage?) -> Void) {
        if let rawBase64 = call.getString("base64Data"), !rawBase64.isEmpty {
            let cleaned = rawBase64.replacingOccurrences(
                of: "^data:image/[^;]+;base64,",
                with: "",
                options: .regularExpression
            )
            if let data = Data(base64Encoded: cleaned, options: .ignoreUnknownCharacters),
               let image = UIImage(data: data) {
                completion(image)
                return
            }
        }
        if let urlStr = call.getString("imageUrl"), let url = URL(string: urlStr) {
            URLSession.shared.dataTask(with: url) { data, _, _ in
                guard let data = data, let rawImg = UIImage(data: data) else {
                    completion(nil)
                    return
                }
                let pad: CGFloat = 24
                let size = CGSize(width: rawImg.size.width + pad * 2, height: rawImg.size.height + pad * 2)
                let renderer = UIGraphicsImageRenderer(size: size)
                let padded = renderer.image { ctx in
                    UIColor.white.setFill()
                    ctx.fill(CGRect(origin: .zero, size: size))
                    rawImg.draw(at: CGPoint(x: pad, y: pad))
                }
                completion(padded)
            }.resume()
            return
        }
        completion(nil)
    }

    @objc func saveToPhotos(_ call: CAPPluginCall) {
        resolveImage(from: call) { image in
            guard let image = image else {
                DispatchQueue.main.async { call.reject("INVALID_IMAGE") }
                return
            }
            let saveBlock = {
                PHPhotoLibrary.shared().performChanges({
                    PHAssetChangeRequest.creationRequestForAsset(from: image)
                }) { success, error in
                    DispatchQueue.main.async {
                        if success {
                            call.resolve(["saved": true])
                        } else {
                            call.reject(error?.localizedDescription ?? "SAVE_FAILED")
                        }
                    }
                }
            }
            if #available(iOS 14, *) {
                PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
                    if status == .authorized || status == .limited {
                        saveBlock()
                    } else {
                        DispatchQueue.main.async { call.reject("PERMISSION_DENIED") }
                    }
                }
            } else {
                PHPhotoLibrary.requestAuthorization { status in
                    if status == .authorized {
                        saveBlock()
                    } else {
                        DispatchQueue.main.async { call.reject("PERMISSION_DENIED") }
                    }
                }
            }
        }
    }
}

@objc(SoundItBridgeViewController)
class SoundItBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(SoundItMediaPlugin())
    }
}

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate, UIWindowSceneDelegate {

    var window: UIWindow?

    private func purgeStaleWebCachesIfBuildChanged() {
        let info = Bundle.main.infoDictionary
        let bundleId = Bundle.main.bundleIdentifier ?? "app.sounditent.com"
        let shortVersion = info?["CFBundleShortVersionString"] as? String ?? "1.0"
        let buildNumber = info?["CFBundleVersion"] as? String ?? "1"
        let currentSignature = "\(bundleId)|\(shortVersion)|\(buildNumber)"
        let signatureKey = "SoundItLastWebCacheBuildSignature"

        let defaults = UserDefaults.standard
        guard defaults.string(forKey: signatureKey) != currentSignature else {
            return
        }

        URLCache.shared.removeAllCachedResponses()

        var cacheTypes: Set<String> = [
            WKWebsiteDataTypeDiskCache,
            WKWebsiteDataTypeMemoryCache,
            WKWebsiteDataTypeOfflineWebApplicationCache,
            WKWebsiteDataTypeFetchCache,
        ]
        if #available(iOS 11.3, *) {
            cacheTypes.insert(WKWebsiteDataTypeServiceWorkerRegistrations)
        }

        WKWebsiteDataStore.default().removeData(ofTypes: cacheTypes, modifiedSince: .distantPast) {
            defaults.set(currentSignature, forKey: signatureKey)
        }
    }

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Ensure a previous build or conflicting bundle ID cannot leave stale HTML/splash/SW caches behind.
        purgeStaleWebCachesIfBuildChanged()
        return true
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        // Called when the app was launched with a url. Feel free to add additional processing here,
        // but if you want the App API to support tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        // Called when the app was launched with an activity, including Universal Links.
        // Feel free to add additional processing here, but if you want the App API to support
        // tracking app url opens, make sure to keep this call
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

    // MARK: - UISceneSession Lifecycle (required by iOS 26+ SDK)

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        // The window is created automatically from the Main storyboard.
        guard let _ = (scene as? UIWindowScene) else { return }
        // Forward cold-start Universal Links and custom URL opens to Capacitor plugins
        for userActivity in connectionOptions.userActivities {
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: userActivity) { _ in }
        }
        if !connectionOptions.urlContexts.isEmpty {
            self.scene(scene, openURLContexts: connectionOptions.urlContexts)
        }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        // Forward URL opens (deep links, OAuth callbacks) to Capacitor plugins
        for context in URLContexts {
            _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: context.url, options: [
                .openInPlace: context.options.openInPlace,
                .sourceApplication: context.options.sourceApplication as Any
            ])
        }
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        // Forward Universal Links to Capacitor plugins
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: userActivity) { _ in }
    }

}
