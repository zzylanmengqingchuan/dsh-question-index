// dsh-question-index — host half.
//
// The question index is a pure browser-side feature: every fact it renders
// (user messages, timestamps, pagination state) already lives in the client
// runtime's session snapshot. This host entry exists only so the Cordis
// loader has a valid plugin row to mount; it provides no services and
// registers no routes.

/** Stable cordis plugin name (matches cordis.patch.yml insert id). */
export const name = 'ui-question-index'

/** No host services are required. */
export const inject = []

/** Nothing to do on the host. */
export function apply() {}
