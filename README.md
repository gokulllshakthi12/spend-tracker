# Spend

An automatic monthly spending tracker for iPhone. Bank transaction SMS go through a Shortcuts automation into
[Scriptable](https://scriptable.app), which shows an Apple Card-style gradient widget coloured by what you spend on.

## Files

| File | What it does |
|---|---|
| `Spend.js` | main script: widgets, dashboard, review, add expense, Shortcut input |
| `SpendCore.js` | SMS parsing, categories, monthly totals |
| `SpendArt.js` | the data-driven gradient background |
| `SpendDash.js` | the in-app dashboard page |

All four `.js` files must be in `iCloud Drive/Scriptable`. Follow [SETUP.md](SETUP.md).

## Tests

No dependencies, just Node:

```
node test/core.test.js
node test/ui.test.js
node test/render.js
```

The tests use a mock of Scriptable and sample SMS modelled on common Indian bank formats. They are not copied
from any real bank message.
