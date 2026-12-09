import { formatLoadError } from './model-loader.js'
import { CadViewer } from './viewer.js'

const viewport = document.getElementById('viewport')
const triadCanvas = document.getElementById('triad')
const tooltip = document.getElementById('tooltip')
const messageBox = document.getElementById('message')
const messageTitle = messageBox.querySelector('h1')
const messageDetail = messageBox.querySelector('p')

function showMessage(title, detail) {
  messageTitle.textContent = title
  messageDetail.textContent = detail
  messageBox.hidden = false
}

function hideMessage() {
  messageBox.hidden = true
}

const orca = window.orca
if (!orca?.document || typeof orca.document.onDidChange !== 'function') {
  showMessage('Can\u2019t show this model', 'CAD Viewer needs Orca 1.4.303 or later.')
} else {
  const viewer = new CadViewer({
    viewport,
    triadCanvas,
    tooltip,
    onSelect(selection) {
      if (typeof orca.document.setSelection === 'function') {
        orca.document.setSelection(selection)
      }
    }
  })

  const themeSub =
    typeof orca.on === 'function' ? orca.on('theme', () => viewer.applyTheme()) : null

  const docSub = orca.document.onDidChange((doc) => {
    try {
      viewer.loadDocument(doc)
      hideMessage()
    } catch (error) {
      viewer.clearModel()
      showMessage('Can\u2019t show this model', formatLoadError(error))
      if (typeof orca.document.setSelection === 'function') {
        orca.document.setSelection(null)
      }
    }
  })

  const cleanup = () => {
    docSub?.dispose?.()
    themeSub?.dispose?.()
    viewer.dispose()
  }
  window.addEventListener('pagehide', cleanup, { once: true })
  window.addEventListener('beforeunload', cleanup, { once: true })
}
