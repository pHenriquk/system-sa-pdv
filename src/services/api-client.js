const apiBaseUrl = (import.meta.env?.VITE_API_URL || '').replace(/\/$/, '')

export async function apiRequest(path, options = {}) {
  const { body, rawBody, headers = {}, ...requestOptions } = options
  let response
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      ...requestOptions,
      credentials: 'include',
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...headers,
      },
      ...(body !== undefined
        ? { body: JSON.stringify(body) }
        : rawBody === undefined ? {} : { body: rawBody }),
    })
  } catch {
    throw new Error('Não foi possível conectar à API. Verifique se o servidor está em execução.')
  }

  if (response.status === 204) return null

  let data
  try {
    data = await response.json()
  } catch {
    throw new Error('A API retornou uma resposta inválida.')
  }

  if (!response.ok) {
    const error = new Error(data.message || 'Não foi possível concluir a solicitação.')
    error.status = response.status
    throw error
  }
  return data
}
