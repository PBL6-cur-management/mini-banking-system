import { IsOptional, IsUUID, Matches } from 'class-validator';
import { ACCOUNT_NUMBER_PREFIX_PATTERN } from '../account.constants';

export class ListAccountsQuery {
  @IsOptional() @IsUUID() ownerId?: string;
  @IsOptional() @Matches(ACCOUNT_NUMBER_PREFIX_PATTERN) number?: string;
}
