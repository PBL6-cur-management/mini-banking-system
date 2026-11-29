import { Matches } from 'class-validator';
import { ACCOUNT_NUMBER_PATTERN } from '../account.constants';

export class LookupQuery {
  @Matches(ACCOUNT_NUMBER_PATTERN) number!: string;
}
