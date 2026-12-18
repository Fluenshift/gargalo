import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Root } from './Root.tsx'
import { forgetOficina } from './legacy'
import { isOficinaLink } from './route'

// An old Oficina link shows the career, under the career's own URL.
if (isOficinaLink(location.pathname, location.search)) history.replaceState(null, '', '/carreira')
void forgetOficina(localStorage, indexedDB)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
