export interface BlockOutput {
  address: string | null;
  amount: number | string;
  isStealth?: boolean;
}

export const getOutputAmount = (output: BlockOutput): number => {
  return Number(output.amount) || 0;
};
