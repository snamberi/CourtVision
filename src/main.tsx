import './cloud/captureLink' // first: takes a sign-in link out of the address
import { startGameAudio } from './audio/gameAudio'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { applyMenuStyle } from './lib/menuStyle'
// Fonts are bundled with the app (not fetched from Google Fonts), so no visitor's IP address is sent to a font CDN and the
// offline Windows edition renders identically without a network. latin-ext covers accented player names.
import '@fontsource/oswald/latin-500.css'
import '@fontsource/oswald/latin-ext-500.css'
import '@fontsource/oswald/latin-600.css'
import '@fontsource/oswald/latin-ext-600.css'
import '@fontsource/oswald/latin-700.css'
import '@fontsource/oswald/latin-ext-700.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-ext-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/ibm-plex-mono/latin-ext-500.css'
import '@fontsource/press-start-2p/latin-400.css'
import '@fontsource/press-start-2p/latin-ext-400.css'
import '@fontsource/vt323/latin-400.css'
import '@fontsource/vt323/latin-ext-400.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-ext-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-ext-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-ext-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/inter/latin-ext-700.css'
import './index.css'
import App from './App.tsx'
import { WebAnalytics } from './components/WebAnalytics'
import { CloudRoot } from './components/cloud/CloudRoot'
import { DeveloperRewards } from './components/cloud/DeveloperRewards'
import { GmAwardsAnnouncement } from './components/cloud/GmAwards'
import { startPwa } from './pwa/pwa'
import { InstallGuideHost } from './components/InstallGuide'
import { applyPerformanceMode } from './lib/performanceMode'
import { applyAccessibility } from './lib/accessibility'
import './a11y.css'
import { applyTheme, readTheme } from './theme/themes'
import { startAccounts } from './cloud/account'
import { startSync } from './cloud/sync'
import { startDailyVisits } from './cloud/dailyVisits'
import { emptyTrash, finishMove, moveUnfinished, watchAccount } from './cloud/accountSlots'
import { saveEverything } from './cloud/accountSwitch'

const root = createRoot(document.getElementById('root')!)
const devPath = location.pathname === '/dev' || location.pathname === '/dev/'
// Another tab changed accounts: this page still has the old one in memory, so it opens again as the new one.
watchAccount(saveEverything)
if (moveUnfinished()) {
  // The phone died or the page was closed in the middle of a change of account: finish it before anything can be played.
  root.render(<main role="status" className="navigation-loading">Switching accounts…</main>)
  void finishMove()
} else if (devPath) {
  const robots = document.querySelector('meta[name="robots"]') ?? document.head.appendChild(document.createElement('meta'))
  robots.setAttribute('name','robots')
  robots.setAttribute('content','noindex,nofollow,noarchive')
  document.title = 'Court Vision'
  void startAccounts()
  root.render(<main>Loading…</main>)
  void import('./components/DevDashboard').then(({default:Dashboard}) => root.render(<StrictMode><Dashboard /></StrictMode>)).catch(() => root.render(<main>Unavailable.</main>))
} else {
startGameAudio()
applyPerformanceMode()
applyAccessibility()
applyTheme(readTheme() ?? 'original')
startPwa()
startSync()
void startAccounts().then(startDailyVisits)
void emptyTrash()

applyMenuStyle()
root.render(
  <StrictMode>
    <App />
    <WebAnalytics />
    <CloudRoot />
    <DeveloperRewards />
    <GmAwardsAnnouncement />
    <InstallGuideHost />
  </StrictMode>,
)

}

import "./components/update50Polish.css";
import "./components/update51Layout.css";
