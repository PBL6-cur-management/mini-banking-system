const VND = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export const formatVnd = (amount: number) => VND.format(amount);
export const formatSignedVnd = (amount: number, direction: 'IN' | 'OUT') =>
  `${direction === 'IN' ? '+' : '−'}${VND.format(amount)}`;
