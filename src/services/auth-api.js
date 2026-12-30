import { apiRequest } from './api-client.js'

export function getSession() {
  return apiRequest('/api/auth/session').then((data) => {
    const user = data?.user
    const validUser = user === null || (
      user !== undefined
      && typeof user === 'object'
      && !Array.isArray(user)
      && ['id', 'name', 'email', 'role', 'organizationId', 'organizationName']
        .every((key) => typeof user[key] === 'string')
    )

    if (!data || typeof data !== 'object' || Array.isArray(data) || !validUser) {
      throw new Error('A API retornou uma resposta inválida.')
    }

    return data
  })
}

export function login(credentials) {
  return apiRequest('/api/auth/login', { method: 'POST', body: credentials })
}

export function requestOrganization(details) {
  return apiRequest('/api/auth/organization-requests', { method: 'POST', body: details })
}

export function logout() {
  return apiRequest('/api/auth/logout', { method: 'POST' })
}
