# Spend for iPhone

See your monthly spending in rupees on your Home Screen. The more you spend in a category, the more of the widget takes on its colour. Add expenses manually or use Apple Shortcuts to log supported Indian bank SMS alerts.

**[Download Spend (.zip)](https://github.com/gokulllshakthi12/spend-tracker/archive/refs/heads/main.zip)** · [Full setup guide](SETUP.md)

## Get help from an AI assistant

Copy this message into an assistant that can open public links.

> Help me install Spend on my iPhone using https://github.com/gokulllshakthi12/spend-tracker and its SETUP.md guide. Give me the download links and walk me through one step at a time. Wait for me to confirm the demo works, then help me add the widget. Ask whether I want manual entry or automatic SMS tracking. Use sample data only.

If your assistant cannot open GitHub, paste the [plain-text guide](https://raw.githubusercontent.com/gokulllshakthi12/spend-tracker/main/SETUP.md) into the chat. You complete the steps and approve permissions on your own iPhone. Keep bank messages, OTPs and your personal spending files private.

## Install on your iPhone

You need iCloud Drive and the free Scriptable app. You can do everything on your phone without a GitHub account.

1. Install [Scriptable from the App Store](https://apps.apple.com/app/scriptable/id1405459188). Open it once and enable iCloud in Scriptable settings.
2. Open [the Spend ZIP](https://github.com/gokulllshakthi12/spend-tracker/archive/refs/heads/main.zip) in Safari and tap **Download**. In **Files → Downloads**, tap the ZIP to unpack it.
3. Open **spend-tracker-main**. Tap **… → Select** and choose only `Spend.js`, `SpendCore.js`, `SpendArt.js` and `SpendDash.js`. Move them directly into **iCloud Drive → Scriptable**. Keep the original filenames.
4. In Scriptable, tap **Spend → Preview with demo data**. You should see a colourful dashboard with sample spending. The demo leaves your own totals unchanged.
5. Hold an empty area of the Home Screen. Tap **Edit → Add Widget** (or **+**), choose **Scriptable**, select a size and tap **Add Widget**. Hold the widget, choose **Edit Widget**, set **Script** to **Spend** and **When Interacting** to **Run Script**. A ₹0 total is normal before your first entry.
6. Choose **Spend → Add expense** for manual entry, or [set up automatic SMS logging](SETUP.md#automatic-sms) in Shortcuts. Tap the widget to check your latest saved total. iOS controls Home Screen refresh times.

**Updating an existing installation?** Replace only the four scripts. Keep your private `Scriptable/spend` folder intact.

## Files

| File | What it does |
|---|---|
| `Spend.js` | main script: widgets, dashboard, review, add expense, Shortcut input |
| `SpendCore.js` | SMS parsing, categories, monthly totals |
| `SpendArt.js` | the data-driven gradient background |
| `SpendDash.js` | the in-app dashboard page |

All four `.js` files must be in `iCloud Drive/Scriptable`. Follow [SETUP.md](SETUP.md).

## Tests

Run these checks with Node.js. No additional dependencies are needed.

```
node test/core.test.js
node test/ui.test.js
node test/render.js
```

The tests use a mock of Scriptable and sample SMS modelled on common Indian bank formats. They are not copied
from any real bank message.
