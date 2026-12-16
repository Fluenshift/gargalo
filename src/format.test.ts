import { describe, expect, it } from 'vitest'
import { count, money, ms, pct } from './format'

describe('format', () => {
  it('writes percentages with a decimal comma, whole at 99.95% and above', () => {
    expect(pct(0.5)).toBe('50,0%')
    expect(pct(0.9912)).toBe('99,1%')
    expect(pct(0.9996)).toBe('100%')
  })
  it('rounds milliseconds, money and counts', () => {
    expect(ms(120.6)).toBe('121 ms')
    expect(money(12.5)).toBe('$12,50')
    expect(count(1234.4)).toBe('1.234')
  })
})
