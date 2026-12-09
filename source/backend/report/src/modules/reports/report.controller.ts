import { Controller, Get, HttpStatus, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import { Auth, CurrentUser } from '../../common/auth/auth.decorators';
import { Role, UserContext } from '../../common/auth/user-context';
import { BillerQuery, CashflowQuery, DailyQuery, ExportQuery, MonthlyQuery } from './report.dto';
import { ReportService } from './report.service';
import { csv } from './report.utils';
import { ApiError } from '../../common/api-error';

function download(res: Response, body: Buffer, type: string, filename: string, dataAsOf: string | null): void {
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('X-Data-As-Of', dataAsOf ?? '');
  res.send(body);
}
async function streamCsv(
  res: Response,
  rows: Iterable<unknown[]>,
  filename: string,
  dataAsOf: string | null,
): Promise<void> {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('X-Data-As-Of', dataAsOf ?? '');
  res.write(Buffer.from([0xef, 0xbb, 0xbf]));
  for (const row of rows) {
    if (res.destroyed) return;
    if (!res.write(csv([row]).subarray(3)))
      await new Promise<void>((resolve) => {
        const ready = () => {
          res.off('drain', ready);
          res.off('close', ready);
          resolve();
        };
        res.once('drain', ready);
        res.once('close', ready);
      });
  }
  res.end();
}
@Controller('reports')
export class ReportController {
  constructor(private readonly reports: ReportService) {}
  @Get('monthly')
  @Auth(Role.CUSTOMER)
  monthly(@CurrentUser() user: UserContext, @Query() query: MonthlyQuery) {
    return this.reports.monthly(user, query.month, query.accountId);
  }

  @Get('cashflow')
  @Auth(Role.CUSTOMER)
  cashflow(@CurrentUser() user: UserContext, @Query() query: CashflowQuery) {
    return this.reports.cashflow(user, query.days, query.accountId);
  }

  @Get('transactions/export')
  @Auth(Role.CUSTOMER)
  async transactions(
    @CurrentUser() user: UserContext,
    @Query() query: ExportQuery,
    @Res() res: Response,
  ): Promise<void> {
    const report = await this.reports.transactions(user, query.accountId, query.from, query.to);
    if (query.format === 'json') {
      res.json(report);
      return;
    }
    const filename = `transactions-${report.accountNumber || report.accountId}-${report.from}-${report.to}`;
    if (query.format === 'csv') {
      function* lines(): Generator<unknown[]> {
        yield ['Báo cáo giao dịch'];
        yield ['Tài khoản', report.accountNumber];
        yield ['Chủ tài khoản', report.ownerName];
        yield ['Từ ngày', report.from];
        yield ['Đến ngày', report.to];
        yield ['Số liệu cập nhật đến', report.dataAsOf];
        yield [
          'Thời điểm',
          'Loại',
          'Chiều',
          'Đối tác',
          'Số tiền (VND)',
          'Trạng thái',
          'Lý do thất bại',
          'Mã tham chiếu',
        ];
        for (const row of report.rows)
          yield [
            row.occurredAt,
            row.kind,
            row.direction,
            row.counterparty,
            row.amount,
            row.status,
            row.failureReason,
            row.referenceId,
          ];
        yield ['Tổng vào', report.totals.in];
        yield ['Tổng ra', report.totals.out];
      }
      await streamCsv(res, lines(), filename + '.csv', report.dataAsOf);
      return;
    }
    if (report.rows.length > 5000)
      throw new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, {
        code: 'LIMIT_EXCEEDED',
        message: 'PDF supports at most 5000 rows; shorten the date range or download CSV',
      });
    const body = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: 'Báo cáo giao dịch', Author: 'MiniBank' } });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk) => chunks.push(chunk as Buffer));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      try {
        doc.font(join(process.cwd(), 'assets', 'NotoSans-Regular.ttf'));
        doc.fontSize(18).text('Báo cáo giao dịch');
        doc.moveDown();
        doc
          .fontSize(10)
          .text(`Tài khoản: ${report.accountNumber}`)
          .text(`Chủ tài khoản: ${report.ownerName}`)
          .text(`Từ ${report.from} đến ${report.to}`)
          .text(`Số liệu cập nhật đến: ${report.dataAsOf ?? 'Chưa có dữ liệu'}`);
        doc.moveDown();
        const money = (value: number) => new Intl.NumberFormat('vi-VN').format(value) + ' VND';
        doc.text(`Tổng vào: ${money(report.totals.in)}    Tổng ra: ${money(report.totals.out)}`);
        doc.moveDown();
        for (const row of report.rows) {
          if (doc.y > 690) doc.addPage();
          doc
            .fontSize(10)
            .text(
              `${new Date(row.occurredAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} | ${row.kind} | ${row.direction}`,
            )
            .text(`Đối tác: ${row.counterparty} | ${money(row.amount)} | ${row.status}`)
            .fontSize(8)
            .text(`Tham chiếu: ${row.referenceId}${row.failureReason ? ' | ' + row.failureReason : ''}`);
          doc.moveDown(0.8);
        }
        if (report.rows.length === 0) doc.text('Không có giao dịch trong khoảng ngày đã chọn.');
        doc.end();
      } catch (error) {
        reject(error);
      }
    });
    download(res, body, 'application/pdf', filename + '.pdf', report.dataAsOf);
  }
  @Get('daily')
  @Auth(Role.STAFF)
  async daily(@Query() query: DailyQuery, @Res() res: Response): Promise<void> {
    const report = await this.reports.daily(query.date);
    if (query.format === 'json') {
      res.json(report);
      return;
    }
    download(
      res,
      csv([
        ['Báo cáo hoạt động ngày', report.date],
        ['Nguồn', report.source],
        ['Số liệu cập nhật đến', report.dataAsOf],
        ['Loại', 'Trạng thái', 'Số giao dịch', 'Tổng tiền (VND)'],
        ...report.byKind.map((row) => [row.kind, row.status, row.count, row.amount]),
        ['Tỷ lệ thất bại', report.failureRate],
        ['Lý do thất bại', 'Số lần'],
        ...report.failureReasons.map((row) => [row.reason, row.count]),
        ['Ngày', 'Số giao dịch thành công', 'Tổng tiền (VND)'],
        ...report.last7Days.map((row) => [row.date, row.count, row.amount]),
      ]),
      'text/csv; charset=utf-8',
      `daily-${report.date}.csv`,
      report.dataAsOf,
    );
  }
  @Get('billers')
  @Auth(Role.STAFF)
  async billers(@Query() query: BillerQuery, @Res() res: Response): Promise<void> {
    const report = await this.reports.billers(query.from, query.to);
    if (query.format === 'json') {
      res.json(report);
      return;
    }
    download(
      res,
      csv([
        ['Báo cáo thu hộ'],
        ['Từ ngày', report.from],
        ['Đến ngày', report.to],
        ['Số liệu cập nhật đến', report.dataAsOf],
        ['Biller', 'Số thanh toán thành công', 'Tổng tiền (VND)', 'Lý do thất bại', 'Số lần thất bại'],
        ...report.billers.flatMap((item) =>
          item.failures.length
            ? item.failures.map((failure, index) => [
                item.billerCode,
                index === 0 ? item.succeededCount : '',
                index === 0 ? item.succeededAmount : '',
                failure.reason,
                failure.count,
              ])
            : [[item.billerCode, item.succeededCount, item.succeededAmount, '', 0]],
        ),
      ]),
      'text/csv; charset=utf-8',
      `billers-${report.from}-${report.to}.csv`,
      report.dataAsOf,
    );
  }
}
