import Cocoa
import SafariServices

let extensionBundleIdentifier = "org.mydre.bastclip.Extension"

class AppDelegate: NSObject, NSApplicationDelegate {
    var window: NSWindow!
    var statusLabel: NSTextField!

    func applicationDidFinishLaunching(_ notification: Notification) {
        let width: CGFloat = 480
        let height: CGFloat = 340

        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: width, height: height),
            styleMask: [.titled, .closable, .miniaturizable],
            backing: .buffered,
            defer: false
        )
        window.title = "myDRE BastClip for Safari"
        window.center()

        let contentView = NSView(frame: NSRect(x: 0, y: 0, width: width, height: height))
        window.contentView = contentView

        let stack = NSStackView()
        stack.orientation = .vertical
        stack.alignment = .centerX
        stack.spacing = 12
        stack.translatesAutoresizingMaskIntoConstraints = false
        contentView.addSubview(stack)

        NSLayoutConstraint.activate([
            stack.leadingAnchor.constraint(equalTo: contentView.leadingAnchor, constant: 28),
            stack.trailingAnchor.constraint(equalTo: contentView.trailingAnchor, constant: -28),
            stack.centerYAnchor.constraint(equalTo: contentView.centerYAnchor),
        ])

        let iconView = NSImageView()
        iconView.image = NSApp.applicationIconImage
        iconView.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            iconView.widthAnchor.constraint(equalToConstant: 72),
            iconView.heightAnchor.constraint(equalToConstant: 72),
        ])
        stack.addArrangedSubview(iconView)

        let titleLabel = NSTextField(labelWithString: "myDRE BastClip (v2.0.0)")
        titleLabel.font = NSFont.boldSystemFont(ofSize: 18)
        stack.addArrangedSubview(titleLabel)

        let subtitleLabel = NSTextField(wrappingLabelWithString: "One-way copy/paste (local → remote) for myDRE Azure Bastion sessions in Safari.")
        subtitleLabel.alignment = .center
        subtitleLabel.textColor = .secondaryLabelColor
        subtitleLabel.font = NSFont.systemFont(ofSize: 13)
        stack.addArrangedSubview(subtitleLabel)

        statusLabel = NSTextField(wrappingLabelWithString: "Checking extension status…")
        statusLabel.alignment = .center
        statusLabel.font = NSFont.systemFont(ofSize: 13, weight: .medium)
        stack.addArrangedSubview(statusLabel)

        let noteLabel = NSTextField(wrappingLabelWithString: "Tip: Because this extension is locally signed without an App Store certificate, enable Safari → Settings → Advanced → \"Show features for web developers\" and then Develop → \"Allow Unsigned Extensions\" before enabling myDRE BastClip in Safari Extensions.")
        noteLabel.alignment = .center
        noteLabel.textColor = .secondaryLabelColor
        noteLabel.font = NSFont.systemFont(ofSize: 11.5)
        stack.addArrangedSubview(noteLabel)

        let buttonRow = NSStackView()
        buttonRow.orientation = .horizontal
        buttonRow.spacing = 10

        let openButton = NSButton(title: "Open Safari Extensions Settings…", target: self, action: #selector(openSafariExtensionPreferences))
        openButton.bezelStyle = .rounded
        openButton.keyEquivalent = "\r"
        buttonRow.addArrangedSubview(openButton)

        let refreshButton = NSButton(title: "Refresh", target: self, action: #selector(refreshState))
        refreshButton.bezelStyle = .rounded
        buttonRow.addArrangedSubview(refreshButton)

        stack.addArrangedSubview(buttonRow)

        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        refreshState()
    }

    @objc func refreshState() {
        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: extensionBundleIdentifier) { [weak self] state, error in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if let error = error {
                    self.statusLabel.stringValue = "Status unavailable: \(error.localizedDescription)"
                    self.statusLabel.textColor = .systemOrange
                    return
                }
                if state?.isEnabled == true {
                    self.statusLabel.stringValue = "Status: Enabled in Safari ✓"
                    self.statusLabel.textColor = .systemGreen
                } else {
                    self.statusLabel.stringValue = "Status: Disabled — enable in Safari → Settings → Extensions"
                    self.statusLabel.textColor = .labelColor
                }
            }
        }
    }

    @objc func openSafariExtensionPreferences() {
        SFSafariApplication.showPreferencesForExtension(withIdentifier: extensionBundleIdentifier) { error in
            if let error = error {
                DispatchQueue.main.async {
                    let alert = NSAlert(error: error)
                    alert.runModal()
                }
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
