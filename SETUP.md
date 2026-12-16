# Set up Spend on your iPhone

You need the free Scriptable app and iCloud Drive. You can set up Spend entirely on your phone.

## 1. Install the scripts
1. Install [Scriptable](https://apps.apple.com/app/scriptable/id1405459188), open it once and enable iCloud in its settings. Check that iCloud Drive is enabled on your phone.
2. In Safari, [download Spend](https://github.com/gokulllshakthi12/spend-tracker/archive/refs/heads/main.zip). Open **Files → Downloads**, tap the ZIP to unzip it and open **spend-tracker-main**.
3. Select `Spend.js`, `SpendCore.js`, `SpendArt.js` and `SpendDash.js`. Move the four files directly to **iCloud Drive → Scriptable**. Leave the test folder behind.
4. In Scriptable tap **Spend → Preview with demo data**. Check that the dashboard opens with sample amounts. If you see a missing module error, check all four names, remove any duplicate suffixes like “ 2” and wait for iCloud to download the files.

## 2. Add the widgets
- Hold an empty Home Screen area, choose **Edit → Add Widget** (or **+**), select **Scriptable**, pick Small, Medium or Large and tap **Add Widget**.
- Hold the new widget and choose **Edit Widget**. Set **Script** to **Spend** and **When Interacting** to **Run Script**. Leave **Parameter** blank for your own spending. Tap outside to finish.
- Small and Medium show your monthly total. Large also lists categories. The more you spend in a category, the more of the gradient takes on its colour.
- For a Lock Screen widget, hold the Lock Screen, tap **Customise → Lock Screen**, then tap the widget area. Add Scriptable and choose **Spend** as its script.

### Optional appearance settings

In **Edit Widget → Parameter**, enter `readable` for a darker background behind the text or `flat` for a plain Small or Medium widget. The default font is SF Pro Rounded. Enter `sf` for SF Pro or `avenir` for Avenir Next.

## 3. Record a purchase

1. Open **Scriptable → Spend → Add expense**.
2. Enter the amount in rupees. You can leave the description blank.
3. Tap **Next**. Choose a category to save, or tap **Cancel** to discard the entry.

Tap the widget or choose **Spend → Open dashboard** to see your latest total. Switch between **Week**, **Month** and **Year** to compare spending. The Home Screen widget becomes eligible to refresh after five minutes. iOS may wait longer.

## 4. Set your budget

Open **Scriptable → Spend → Settings** to adjust the monthly budget and the day your spending month begins.

## 5. Correct or reset expenses

Open **Scriptable → Spend → Manage entries**.

- **Delete one expense** removes a mistake. Choose **Add expense** to enter the correction.
- **Clear this month** removes every expense in the current budget month. Check the count and total before confirming.
- **Undo last deletion** restores the last expense or batch you removed.

## Privacy and updates

Spend keeps the original records for undo. Keep the entire **iCloud Drive → Scriptable → spend** folder private and intact. When updating, replace only the four JavaScript files. Share the [project link](https://github.com/gokulllshakthi12/spend-tracker) with friends.
