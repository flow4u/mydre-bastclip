import AppKit
import SafariServices
import os.log

@objc(SafariWebExtensionHandler)
class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    private let logger = Logger(subsystem: "org.mydre.bastclip.Extension", category: "native")

    func beginRequest(with context: NSExtensionContext) {
        let request = context.inputItems.first as? NSExtensionItem
        let message = request?.userInfo?[SFExtensionMessageKey] as? [String: Any]
        let action = message?["action"] as? String

        var responsePayload: [String: Any] = ["ok": false]

        if action == "readClipboard" {
            let text = NSPasteboard.general.string(forType: .string)
            if let text = text {
                responsePayload = ["ok": true, "text": text]
            } else {
                responsePayload = ["ok": false, "text": ""]
            }
        } else {
            logger.debug("Unhandled native message action: \(action ?? "nil", privacy: .public)")
        }

        let response = NSExtensionItem()
        response.userInfo = [SFExtensionMessageKey: responsePayload]
        context.completeRequest(returningItems: [response], completionHandler: nil)
    }
}
