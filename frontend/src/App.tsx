import { BrowserRouter } from 'react-router-dom'
import SessionGate from './auth/SessionGate'

export default function App() {
  return <BrowserRouter><SessionGate /></BrowserRouter>
}
