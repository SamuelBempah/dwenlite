import { Navigate, Route, Routes } from 'react-router-dom'
import Welcome from './pages/Welcome'
import SignIn from './pages/SignIn'
import CogniHome from './pages/CogniHome'
import SharedResult from './pages/SharedResult'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Welcome />} />
      <Route path="/login" element={<SignIn />} />
      <Route path="/app" element={<CogniHome />} />
      <Route path="/s/:id" element={<SharedResult />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
