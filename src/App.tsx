import { NhostProvider } from '@nhost/react'
import { NhostApolloProvider } from '@nhost/react-apollo'
import { nhost } from './lib/nhost'
import AuthGuard from './components/Auth/AuthGuard'
import ChatApp from './components/Chat/ChatApp'

function App() {
  return (
    <NhostProvider nhost={nhost}>
      <NhostApolloProvider nhost={nhost}>
        <AuthGuard>
          <ChatApp />
        </AuthGuard>
      </NhostApolloProvider>
    </NhostProvider>
  )
}

export default App