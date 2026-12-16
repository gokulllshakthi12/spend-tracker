# Spend: setup (about 15 minutes)

An automatic spending tracker for iPhone: bank SMS -> Shortcuts -> Scriptable -> Apple Card-style widgets.
Spend saves transaction messages in your own Scriptable folder, which syncs via iCloud when enabled. Never share that folder or paste your bank messages into an AI chat. Share the [public project link](https://github.com/gokulllshakthi12/spend-tracker) instead.

You can use manual entry alone. Follow steps 1 and 2, then tap **Spend → Add expense**. Step 3 is optional.

## 1. Install the scripts
1. Install [Scriptable](https://apps.apple.com/app/scriptable/id1405459188), open it once and enable iCloud in its settings. Check that iCloud Drive is enabled on your phone.
2. In Safari, [download Spend](https://github.com/gokulllshakthi12/spend-tracker/archive/refs/heads/main.zip). Open **Files → Downloads**, tap the ZIP to unzip it and open **spend-tracker-main**.
3. Select `Spend.js`, `SpendCore.js`, `SpendArt.js` and `SpendDash.js`. Move the four files directly to **iCloud Drive → Scriptable**. Leave the test folder behind.
4. In Scriptable tap **Spend → Preview with demo data**. Check that the dashboard opens with sample amounts. If you see a missing module error, check all four names, remove any duplicate suffixes like “ 2” and wait for iCloud to download the files.

## 2. Add the widgets
- Hold an empty Home Screen area, choose **Edit → Add Widget** (or **+**), select **Scriptable**, pick Small, Medium or Large and tap **Add Widget**.
- Long-press the new widget > Edit Widget: **Script = Spend**, **When Interacting = Run Script**.
- Optional **Parameter** (words can be combined, e.g. `avenir readable`):
  - `demo`: show demo data until real transactions arrive.
  - `readable`: darker area behind the text. The default is full-vibrance colour, where the white total on the orange corner is only about 2.3:1 contrast (same trade-off as your approved card).
  - `flat`: plain black/white background instead of the gradient.
  - The default font is SF Pro Rounded. Use `sf` for the original SF Pro or `avenir` for Avenir Next.
- The gradient blends colours in proportion to categorized spending. For example, ₹2,000 in Entertainment and ₹500 in Food gives roughly 80% pink-red and 20% orange. Payments awaiting review count toward the total and gain a colour after categorization.
- What each size shows: Small and Medium are the approved card (month, total, "Spent this month · N days left"). Large adds the card plus a text list of categories. No charts or bars anywhere.
- Lock Screen: long-press the Lock Screen > Customize > add a Scriptable widget (circular, rectangular or inline), Script = Spend. The ring shows how much of your monthly budget is used.

<a id="automatic-sms"></a>

## 3. Automatically log bank SMS with Shortcuts
Create one shortcut, then one automation per trigger phrase.

**Shortcut "Log Spend"** (Shortcuts app > + )
1. Add a **Text** action and insert the **Shortcut Input** variable. If iOS offers message properties, select the message body.
2. Add **Run Script** from Scriptable. Choose **Spend** and set **Parameter** to the **Text** result. Save as **Log Spend**.
Optionally add **Show Notification** with the result of **Run Script** to see the updated monthly total immediately after each debit. This may expose payment details on your Lock Screen. The script appends the SMS to `inbox.log`, ignores OTPs, failed payments and promos, drops duplicates, and, only when it does not recognise the payee, sends you a notification "₹20 to Gokul, tap to choose a category".

**Automations** (Shortcuts > Automation > + > Personal Automation > **Message**)
1. Message Contains: `debited` > Next > Run Shortcut **Log Spend** (input: Shortcut Input) > turn on **Run Immediately** (called "Confirm Before Run" off on newest iOS) and turn **Notify When Run** off. Allow running when locked if iOS offers it.
2. Repeat for `Sent Rs`, `Spent` and `paid`. The trigger is a plain phrase match (no wildcards), which is why there is one automation per phrase. Alternatively use **Sender** and type your bank's sender ID.

**If Run Script flashes open the Scriptable app** and that annoys you, use the fallback that never touches Scriptable:
Shortcut actions: **Format Date** (Current Date, ISO 8601) > **Text** with three lines: the formatted date, `Shortcut Input`, `@@@@` > **Append to File** > pick `iCloud Drive/Scriptable/spend/inbox.log` (Scriptable creates it the first time you open Spend). You lose the instant "unknown payee" notification; open Spend → Review to categorize unknown payees.

**Optional test that adds ₹20 to your actual ledger.** For a preview without saving an expense, use **Preview with demo data** instead. To test the automation input, make a shortcut with a Text action containing
`Sent Rs.20.00 From HDFC Bank A/C *1234 To TEST On 09/12/26 Ref 123456789012` > Run Script Spend (Parameter: that text). Run it, open Spend, and check the numbers.

## 4. Teach it who is who (once per payee)
- Tap the notification, or the **Review** option in Spend.
- Pick a category. Then choose **Always** (e.g. "Sri Murugan Tea Stall" = Cafes), **Only under ₹X** (for a person like "Gokul" who is a tea shop owner: small amounts become Cafes, a ₹5,000 transfer stays "needs review"), or **Just this time**.
- Cash or anything with no SMS: Spend > **Add expense**, or put this in an Action Button / Back Tap shortcut:
  `scriptable:///run?scriptName=Spend&mode=add&amount=50&cat=food&note=Tea` (leave amount out to be asked).
  Categories: food, clothes, groceries, transport, bills, entertainment, health, travel, people, cash.

## 5. Settings
Spend > Settings: monthly budget (default ₹25,000) and the day your month starts (default 1). The month resets automatically; nothing is deleted, so Week/Month/Year history keeps growing.

## What is where
| File (iCloud Drive/Scriptable/spend/) | Purpose |
|---|---|
| inbox.log | every raw SMS, with timestamp (source of truth; you can fix the parser and reprocess) |
| rules.json | learned payee/VPA -> category rules |
| overrides.json | one-off corrections |
| settings.json | budget, month start day |

## Honest limits
- **Tested here:** the parser, categorizer, month maths, dedupe and the whole script against a mock of Scriptable, plus the gradient and the dashboard rendering in a browser. **Not tested:** on a real iPhone, with your banks' real SMS, or the Shortcuts automation. Expect to adjust the regexes in `SpendCore.js` (`extractPayee`, `findAmount`) after you see your own messages.
- The sample SMS in the tests are modelled on common formats, not copied from your banks.
- Spend allows a refresh after five minutes. iOS may wait longer. If the Home Screen looks stale, open Scriptable → Spend → Preview Medium widget to see the current numbers and colours. If the preview matches the dashboard but the Home Screen stays stale, remove and re-add just the widget and select Spend again. Keep your data folder intact.
- Separate bank references count separately. Without a reference, matching alerts within two minutes can still merge, and delayed duplicate alerts can count twice.
- Widget amounts use the normal system digits, so columns line up by right-alignment, not true tabular figures (the dashboard does use tabular figures).
- Widgets cannot animate or blur; the gradient is drawn as an image. The dashboard (WebView) has the interactive parts.
- Only debits count as spending. Credits and refunds are stored but ignored for now.

## Correct or reset expenses

Open **Scriptable → Spend → Manage entries**. Choose **Delete one expense** to remove a mistake, then use **Add expense** to enter the correction. **Clear this month** removes every expense in the current budget month, including real payments. Check the total before confirming. **Undo last deletion** restores the most recent deletion or batch.

Deleted expenses disappear from totals and history on the next refresh. The original records stay in inbox.log for recovery. Keep deleted.json alongside it to preserve deletions. Settings and learned rules stay in place.
