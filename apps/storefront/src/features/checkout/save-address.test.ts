import { describe, expect, it } from 'vitest';
import type { CustomerAddress, LastAddress } from '@smartapp/core';
import { addressToSave } from './save-address';

const address: LastAddress = {
  spot: null,
  zoneId: 'zone-a',
  addressLine: '12 Mabini St',
  houseNo: '',
  floor: '',
  landmark: 'Beside the bank',
};
const kept: CustomerAddress = {
  id: 'a1',
  label: 'Home',
  addressLine: '12  mabini st ',
  houseNo: null,
  floor: null,
  landmark: 'Beside the bank',
  spot: null,
  zoneId: 'zone-a',
  isDefault: false,
};

describe('addressToSave', () => {
  it('keeps a new address, with empty boxes as null', () => {
    expect(addressToSave([], address, 'new')).toEqual({
      ...address,
      id: 'new',
      label: '12 Mabini St',
      houseNo: null,
      floor: null,
      isDefault: false,
    });
  });

  it('skips one that is already there, however it was typed', () => {
    expect(addressToSave([kept], address, 'new')).toBeNull();
    expect(addressToSave([{ ...kept, zoneId: 'zone-b' }], address, 'new')).not.toBeNull();
  });

  it('skips when the account holds ten', () => {
    const full = Array.from({ length: 10 }, (_, i) => ({
      ...kept,
      id: `a${i}`,
      addressLine: `${i} Rizal St`,
    }));
    expect(addressToSave(full, address, 'new')).toBeNull();
  });
});
