# Spend for iPhone

See your monthly spending in rupees on your Home Screen. The more you spend in a category, the more of the widget takes on its colour. To log a purchase, tap **+**, enter the amount and choose a category.

**[Download Spend (.zip)](https://github.com/gokulllshakthi12/spend-tracker/archive/refs/heads/main.zip)** · [Full setup guide](SETUP.md)

## Install on your iPhone

You need iCloud Drive and the free Scriptable app. You can do everything on your phone without a GitHub account.

1. Install [Scriptable from the App Store](https://apps.apple.com/app/scriptable/id1405459188). Open it once and enable iCloud in Scriptable settings.
2. Open [the Spend ZIP](https://github.com/gokulllshakthi12/spend-tracker/archive/refs/heads/main.zip) in Safari and tap **Download**. In **Files → Downloads**, tap the ZIP to unpack it.
3. Open **spend-tracker-main**. Tap **… → Select** and choose only `Spend.js`, `SpendCore.js`, `SpendArt.js` and `SpendDash.js`. Move them directly into **iCloud Drive → Scriptable**. Keep the original filenames.
4. In Scriptable, tap **Spend → Settings → Previews → Demo dashboard**. You should see a colourful dashboard with sample spending. The demo leaves your own totals unchanged.
5. Hold an empty area of the Home Screen. Tap **Edit → Add Widget** (or **+**), choose **Scriptable**, select a size and tap **Add Widget**. Hold the widget, choose **Edit Widget**, set **Script** to **Spend** and **When Interacting** to **Run Script**. A ₹0 total is normal before your first entry.
6. Open **Spend**, tap **+**, enter the amount, choose a category and tap **Add expense**. Tap the widget to check your latest saved total. iOS controls Home Screen refresh times.

**Updating an existing installation?** Replace only the four scripts. Keep your private `Scriptable/spend` folder intact.

## Get help from an AI assistant

Copy this message into an assistant that can open public links.

> Help me install Spend on my iPhone using https://github.com/gokulllshakthi12/spend-tracker and its SETUP.md guide. Give me the download links and walk me through one step at a time. Wait for me to confirm the demo works, then help me add the widget. Explain how to add an expense manually. Use the demo for practice so my totals stay unchanged.

If your assistant cannot open GitHub, paste the [plain-text guide](https://raw.githubusercontent.com/gokulllshakthi12/spend-tracker/main/SETUP.md) into the chat. You complete the steps and approve permissions on your own iPhone. Keep your spending files private.

## Files

| File | What it does |
|---|---|
| `Spend.js` | widgets, dashboard and expense entry |
| `SpendCore.js` | categories and spending totals |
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

If Spend opens to a blank screen, follow the [backup instructions](SETUP.md#if-spend-opens-to-a-blank-screen).
