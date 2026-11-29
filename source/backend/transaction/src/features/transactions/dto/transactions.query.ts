import { IsDateString, IsIn, IsOptional, IsUUID, Length } from 'class-validator';
import { PageQuery } from '../../../common/page';
import { TxnKind } from '../domain/txn-kind';
import { TxnStatus } from '../domain/txn-status';
import { DATE_KEY_LENGTH } from '../transaction.constants';

// Every param is declared because forbidNonWhitelisted rejects unknown ones; userId and id are read for staff only.
export class TransactionsQuery extends PageQuery {
  @IsOptional() @IsIn(Object.values(TxnKind)) kind?: TxnKind;
  @IsOptional() @IsIn(Object.values(TxnStatus)) status?: TxnStatus;
  @IsOptional() @IsDateString({ strict: true }) @Length(DATE_KEY_LENGTH, DATE_KEY_LENGTH) from?: string;
  @IsOptional() @IsDateString({ strict: true }) @Length(DATE_KEY_LENGTH, DATE_KEY_LENGTH) to?: string;
  @IsOptional() @IsUUID() userId?: string;
  @IsOptional() @IsUUID() id?: string;
}
