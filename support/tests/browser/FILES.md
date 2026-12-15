# support/tests/browser

Mocked browser fixtures and Playwright scenarios, served with npm run dev:fixtures from support/. All fixture checks use port 5179.

This folder is outside the production deployment root.

## Files

| File | Purpose |
| --- | --- |
| [admin-experience.check.cjs](admin-experience.check.cjs) | Playwright scenario for admin experience. |
| [admin-workflow.fixture.jsx](admin-workflow.fixture.jsx) | Local mocked browser fixture for admin workflow. |
| [admin-workflow.html](admin-workflow.html) | HTML entry point for its matching local browser fixture. |
| [chat.fixture.jsx](chat.fixture.jsx) | Local mocked browser fixture for chat. |
| [chat.html](chat.html) | HTML entry point for its matching local browser fixture. |
| [content-navigation.check.cjs](content-navigation.check.cjs) | Playwright scenario for content navigation. |
| [create-dialogs.check.cjs](create-dialogs.check.cjs) | Playwright scenario for create dialogs. |
| [direct-editing.css](direct-editing.css) | Styles used only by its browser fixture. |
| [direct-editing.fixture.jsx](direct-editing.fixture.jsx) | Local mocked browser fixture for direct editing. |
| [direct-editing.html](direct-editing.html) | HTML entry point for its matching local browser fixture. |
| [governance.check.cjs](governance.check.cjs) | Playwright scenario for governance. |
| [governance.fixture.jsx](governance.fixture.jsx) | Local mocked browser fixture for governance. |
| [governance.html](governance.html) | HTML entry point for its matching local browser fixture. |
| [navigation.fixture.jsx](navigation.fixture.jsx) | Local mocked browser fixture for navigation. |
| [navigation.html](navigation.html) | HTML entry point for its matching local browser fixture. |
| [platform-support.check.cjs](platform-support.check.cjs) | Playwright scenario for platform support. |
| [purchase-recovery.fixture.jsx](purchase-recovery.fixture.jsx) | Local mocked browser fixture for purchase recovery. |
| [purchase-recovery.html](purchase-recovery.html) | HTML entry point for its matching local browser fixture. |
| [settings-refinement.css](settings-refinement.css) | Styles used only by its browser fixture. |
| [settings-refinement.fixture.jsx](settings-refinement.fixture.jsx) | Local mocked browser fixture for settings refinement. |
| [settings-refinement.html](settings-refinement.html) | HTML entry point for its matching local browser fixture. |
| [settings.fixture.jsx](settings.fixture.jsx) | Local mocked browser fixture for settings. |
| [settings.html](settings.html) | HTML entry point for its matching local browser fixture. |
| [ui-customization.check.cjs](ui-customization.check.cjs) | Playwright scenario for ui customization. |

Regenerate folder guides from support/ with `npm run docs:folders`.
