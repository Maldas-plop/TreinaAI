
import { io } from 'socket.io-client'
import { criarCliente } from '../../shared/api/cliente.js'

export const apiTreinaAi = criarCliente(import.meta.env.VITE_API_URL || 'http://localhost:3000', io)
