import UIKit
import Capacitor
import CoreLocation
import WeatherKit

/// 換掉 Capacitor 預設的畫面控制器，只為了把自己寫的天氣外掛掛上去
class PomoBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(PomoWeatherPlugin())
    }
}

/// 番茄讀書會的天氣：用「大概的位置」（Info.plist 設了 NSLocationDefaultAccuracyReduced）問 WeatherKit 現在的天氣，
/// 讓讀書房的窗外跟著下雨、下雪。位置只在手機上用來問天氣，不存、不傳給我們的伺服器。
/// JS：Capacitor.Plugins.PomoWeather.status() / request() / current()
@objc(PomoWeatherPlugin)
public class PomoWeatherPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    public let identifier = "PomoWeatherPlugin"
    public let jsName = "PomoWeather"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "request", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "current", returnType: CAPPluginReturnPromise)
    ]

    private var manager: CLLocationManager?
    private var authCalls: [CAPPluginCall] = []
    private var locCalls: [CAPPluginCall] = []
    private var lastLocation: CLLocation?
    private var lastAt: Date?

    private func mgr() -> CLLocationManager {
        if let m = manager { return m }
        let m = CLLocationManager()
        m.delegate = self
        m.desiredAccuracy = kCLLocationAccuracyReduced
        manager = m
        return m
    }

    private func permString(_ s: CLAuthorizationStatus) -> String {
        switch s {
        case .authorizedAlways, .authorizedWhenInUse: return "granted"
        case .denied, .restricted: return "denied"
        default: return "prompt"
        }
    }

    private var weatherAvailable: Bool {
        if #available(iOS 16.0, *) { return true }
        return false
    }

    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["perm": self.permString(self.mgr().authorizationStatus), "weather": self.weatherAvailable])
        }
    }

    @objc func request(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let m = self.mgr()
            if m.authorizationStatus != .notDetermined {
                call.resolve(["perm": self.permString(m.authorizationStatus)])
                return
            }
            self.authCalls.append(call)
            m.requestWhenInUseAuthorization()
        }
    }

    @objc func current(_ call: CAPPluginCall) {
        guard weatherAvailable else { call.reject("iOS 16 以上才有 WeatherKit", "UNSUPPORTED"); return }
        DispatchQueue.main.async {
            let m = self.mgr()
            if self.permString(m.authorizationStatus) != "granted" { call.reject("沒有位置權限", "PERM"); return }
            // 大概的位置一小時內用同一個就好，省電
            if let loc = self.lastLocation, let at = self.lastAt, Date().timeIntervalSince(at) < 3600 {
                self.fetch(loc, call)
                return
            }
            self.locCalls.append(call)
            if self.locCalls.count == 1 { m.requestLocation() }
        }
    }

    public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let s = manager.authorizationStatus
        if s == .notDetermined { return }
        let calls = authCalls
        authCalls.removeAll()
        calls.forEach { $0.resolve(["perm": permString(s)]) }
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let loc = locations.last else { return }
        lastLocation = loc
        lastAt = Date()
        let calls = locCalls
        locCalls.removeAll()
        calls.forEach { fetch(loc, $0) }
    }

    public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        let calls = locCalls
        locCalls.removeAll()
        calls.forEach { $0.reject("抓不到位置：\(error.localizedDescription)", "LOCATION") }
    }

    private func fetch(_ loc: CLLocation, _ call: CAPPluginCall) {
        guard #available(iOS 16.0, *) else { call.reject("iOS 16 以上才有 WeatherKit", "UNSUPPORTED"); return }
        Task {
            do {
                let (now, days) = try await WeatherService.shared.weather(for: loc, including: .current, .daily)
                var out: [String: Any] = [
                    "condition": String(describing: now.condition),
                    "cloud": now.cloudCover,
                    "rain": now.precipitationIntensity.converted(to: .kilometersPerHour).value * 1_000_000,   // 公里／小時換成毫米／小時
                    "temp": now.temperature.converted(to: .celsius).value,
                    "daylight": now.isDaylight
                ]
                if let today = days.forecast.first {
                    if let r = today.sun.sunrise { out["sunrise"] = r.timeIntervalSince1970 * 1000 }
                    if let s = today.sun.sunset { out["sunset"] = s.timeIntervalSince1970 * 1000 }
                }
                if let a = try? await WeatherService.shared.attribution {
                    out["legal"] = a.legalPageURL.absoluteString
                    out["mark"] = a.combinedMarkLightURL.absoluteString
                }
                call.resolve(out)
            } catch {
                call.reject("Apple 天氣沒有回應：\(error.localizedDescription)", "WEATHER")
            }
        }
    }
}
