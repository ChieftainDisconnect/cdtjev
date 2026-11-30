// free signals: https://194-242-56-10.sslip.io/m/gh
/* eslint-disable unimport/auto-insert */
// Mock for #build/fetch.mjs — tests override $fetch via vi.mock
export const $fetch = () => Promise.resolve({ data: [] })
