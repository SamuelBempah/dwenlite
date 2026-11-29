import { Navigate, Route, Routes } from 'react-router-dom'
import Welcome from './pages/Welcome'
import SignIn from './pages/SignIn'
import CogniHome from './pages/CogniHome'
import SharedResult from './pages/SharedResult'
import Coins from './pages/Coins'
import Terms from './pages/Terms'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Welcome />} />
      <Route path="/login" element={<SignIn />} />
      <Route path="/app" element={<CogniHome />} />
      <Route path="/coins" element={<Coins />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/s/:id" element={<SharedResult />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
