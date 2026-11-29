import { IsDateString, IsOptional, Length } from 'class-validator';
import { PageQuery } from '../../../common/page';
import { DATE_KEY_LENGTH } from '../account.constants';

export class EntriesQuery extends PageQuery {
  @IsOptional() @IsDateString({ strict: true }) @Length(DATE_KEY_LENGTH, DATE_KEY_LENGTH) from?: string;
  @IsOptional() @IsDateString({ strict: true }) @Length(DATE_KEY_LENGTH, DATE_KEY_LENGTH) to?: string;
}
