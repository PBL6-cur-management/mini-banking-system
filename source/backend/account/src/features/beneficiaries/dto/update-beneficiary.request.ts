import { Transform } from 'class-transformer';
import { IsString, Length } from 'class-validator';
import { NICKNAME_MAX_LENGTH } from './create-beneficiary.request';

export class UpdateBeneficiaryRequest {
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @Length(1, NICKNAME_MAX_LENGTH) nickname!: string;
}
