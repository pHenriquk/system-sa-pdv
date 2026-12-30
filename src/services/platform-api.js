export async function platformRequest(path, token, options = {}) {
  const response = await fetch(path, {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  })
  const text = await response.text()
  let data
  try {
    data = text ? JSON.parse(text) : {}
  } catch {
    throw new Error('A resposta do servidor não pôde ser interpretada.')
  }
  if (!response.ok) {
    throw new Error(data.message || 'Não foi possível concluir a operação.')
  }
  return data
}

export function listPlatformOrganizations(token, status = 'pending') {
  return platformRequest(`/api/platform/organizations?status=${encodeURIComponent(status)}`, token)
}

export function reviewPlatformOrganization(token, id, status) {
  return platformRequest(`/api/platform/organizations/${encodeURIComponent(id)}`, token, {
    method: 'PATCH',
    body: { status },
  })
}
