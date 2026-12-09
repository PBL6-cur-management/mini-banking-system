import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';

export class MonthlyQuery {
  @IsOptional() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) month?: string;
  @IsOptional() @IsUUID() accountId?: string;
}
export class CashflowQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(7) @Max(30) days?: number = 14;
  @IsOptional() @IsUUID() accountId?: string;
}
export class ExportQuery {
  @IsUUID() accountId!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
  @IsOptional() @IsIn(['json', 'csv', 'pdf']) format: 'json' | 'csv' | 'pdf' = 'json';
}
export class DailyQuery {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) date?: string;
  @IsOptional() @IsIn(['json', 'csv']) format: 'json' | 'csv' = 'json';
}
export class BillerQuery {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
  @IsOptional() @IsIn(['json', 'csv']) format: 'json' | 'csv' = 'json';
}
