import { describe, expect, it } from 'vitest';
import { PRODUCT_NAME } from './config';

describe('config', () => {
  it('exposes the product name', () => {
    expect(PRODUCT_NAME).toBe('Tabby Lane');
  });
});
