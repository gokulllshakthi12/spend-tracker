# Set up Spend on your iPhone

You need the free Scriptable app and iCloud Drive. You can set up Spend entirely on your phone.

## 1. Install the scripts
1. Install [Scriptable](https://apps.apple.com/app/scriptable/id1405459188), open it once and enable iCloud in its settings. Check that iCloud Drive is enabled on your phone.
2. In Safari, [download Spend](https://github.com/gokulllshakthi12/spend-tracker/archive/refs/heads/main.zip). Open **Files → Downloads**, tap the ZIP to unzip it and open **spend-tracker-main**.
3. Select `Spend.js`, `SpendCore.js`, `SpendArt.js` and `SpendDash.js`. Move the four files directly to **iCloud Drive → Scriptable**. Leave the test folder behind.
4. In Scriptable tap **Spend → Settings → Previews → Demo dashboard**. Check that the dashboard opens with sample amounts. If you see a missing module error, check all four names, remove any duplicate suffixes like “ 2” and wait for iCloud to download the files.

## 2. Add the widgets
- Hold an empty Home Screen area, choose **Edit → Add Widget** (or **+**), select **Scriptable**, pick Small, Medium or Large and tap **Add Widget**.
- Hold the new widget and choose **Edit Widget**. Set **Script** to **Spend** and **When Interacting** to **Run Script**. Leave **Parameter** blank for your own spending. Tap outside to finish.
- Small and Medium show your monthly total. Large also lists categories. The more you spend in a category, the more of the gradient takes on its colour.
- For a Lock Screen widget, hold the Lock Screen, tap **Customise → Lock Screen**, then tap the widget area. Add Scriptable and choose **Spend** as its script.

### Optional appearance settings

In **Edit Widget → Parameter**, enter `readable` for a darker background behind the text or `flat` for a plain Small or Medium widget. The default font is SF Pro Rounded. Enter `sf` for SF Pro or `avenir` for Avenir Next.

## 3. Record a purchase

1. Tap the widget or open **Scriptable → Spend**.
2. Tap **+**, enter the amount in rupees and choose a category.
3. Tap **Add expense** to save. To practise without changing your total, tap **Cancel** instead.

The dashboard shows your latest saved spending. Switch between **Week**, **Month** and **Year** to compare periods. The Home Screen widget becomes eligible to refresh after five minutes. iOS may wait longer.

## 4. Personalise Spend

Tap the gear to open **Settings**. Tap outside the menu or tap **Done** to close it.

- **Categories → New category** lets you choose a name and colour. Save it before entering the expense.
- **Categories → an existing category** lets you change its name and colour. Past entries keep their amounts and use the updated name and colour.
- **Categories → Reorder** lets you move rows with the arrows. Tap **Save** to update the dashboard list and expense picker.
- **Categories → an existing category → Delete category** removes it from new expenses after confirmation. Existing expenses still count. To bring it back, scroll to **Deleted categories**, tap its name and choose **Restore**.
- **Budget and month start** lets you set your monthly budget and the day your spending month begins.

## 5. Correct or reset expenses

Open **Settings → Manage entries**.

- **Delete one expense** removes a mistake. Tap **+** on the dashboard to enter the correction.
- **Clear this month** removes every expense in the current budget month. Check the count and total before confirming.
- **Undo last deletion** restores the last expense or batch you removed.

## Privacy and updates

Spend keeps the original records for undo. Keep the entire **iCloud Drive → Scriptable → spend** folder private and intact. When updating, replace only the four JavaScript files. Share the [project link](https://github.com/gokulllshakthi12/spend-tracker) with friends.

## If Spend opens to a blank screen

Close the blank screen. In Files, open the **Optional** folder in the extracted ZIP and copy **SpendBackup.js** into **iCloud Drive → Scriptable** beside the four installed scripts. Keep its name unchanged. In Scriptable, tap **SpendBackup** and choose **View dashboard**, **Add expense** or **Manage entries**. Reopen SpendBackup after adding an expense to see your updated total. Both scripts use the same spending data. Keep the **spend** folder intact.
