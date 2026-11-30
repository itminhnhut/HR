import { describe, expect, it } from 'vitest';
import {
  APPLICANT_TEMPLATE_KEYS,
  DEFAULT_MESSAGE_TEMPLATES,
  outlookComposeUrl,
  TEMPLATE_KEYS,
} from '../message-templates.js';
import {
  fillPayslipTemplate,
  payslipFileName,
  payslipMailDetails,
  payslipReplyByOf,
  placeholderTokensFor,
} from './payslip.js';
import { renderMailHtml } from './render-html.js';
import { renderMailText } from './render-text.js';

/** The payslip mail of Mẫu thư, filled for a made-up employee. */
const values = {
  fullName: 'Người Thử A',
  month: '10/2026',
  payDate: '05/11/2026',
  netPay: '9.000.000 đ',
  hrName: 'HR Thử',
  hrPhone: '0900000000',
  company: 'Top Flow',
  replyBy: '01/12/2026',
};
const details = payslipMailDetails({ name: 'HR Thử', phone: '', title: '', alias: '', email: 'hr@example.com' });

describe('payslip mail template', () => {
  it('should fill the name and the month, leave the pay date and amounts out of the default text', () => {
    // Act
    const { content, missing } = fillPayslipTemplate(DEFAULT_MESSAGE_TEMPLATES.payslip, values);

    // Assert
    expect(content.subject).toBe('[Top Flow] Phiếu lương tháng 10/2026 - Người Thử A');
    expect(content.body).toBe(
      'Thân gửi anh/chị Người Thử A,\n\nPhòng Nhân sự gửi anh/chị phiếu lương tháng 10/2026, chi tiết ở ngay bên dưới.',
    );
    expect(missing).toEqual([]);
    expect(renderMailText(content, details)).not.toContain('9.000.000');
    expect(renderMailText(content, details)).not.toContain('Ngày chi trả');
  });

  it('should end by asking to check the payslip and reply before noon of the day after, with no separate closing line', () => {
    // Act
    const { content } = fillPayslipTemplate(DEFAULT_MESSAGE_TEMPLATES.payslip, values);
    const text = renderMailText(content, details);
    const html = renderMailHtml(content, details);

    // Assert
    expect(content.callout).toBe(
      'Anh/Chị vui lòng kiểm tra thông tin phiếu lương. Nếu có thắc mắc hoặc cần điều chỉnh, vui lòng phản hồi Phòng Nhân sự để được hỗ trợ trước 12h ngày 01/12/2026.',
    );
    expect(content.closing).toBe('');
    expect(text).not.toContain('Cảm ơn');
    expect(html).toContain('vui lòng kiểm tra thông tin phiếu lương');
    expect(text).toContain('trước 12h ngày 01/12/2026.\n\nThân mến,');
  });

  it('should still fill {Ngày trả} when HR puts it back in the template', () => {
    // Arrange
    const template = { ...DEFAULT_MESSAGE_TEMPLATES.payslip, note: 'Ngày chi trả: {Ngày trả}.' };

    // Act
    const { content, missing } = fillPayslipTemplate(template, values);

    // Assert
    expect(content.note).toBe('Ngày chi trả: 05/11/2026.');
    expect(missing).toEqual([]);
  });

  it('should put the net pay in when HR adds {Thực nhận} to the template', () => {
    // Arrange
    const template = { ...DEFAULT_MESSAGE_TEMPLATES.payslip, closing: 'Thực nhận: {Thực nhận}.' };

    // Act
    const { content } = fillPayslipTemplate(template, values);

    // Assert
    expect(content.closing).toBe('Thực nhận: 9.000.000 đ.');
  });

  it('should list a field without a value and leave its token in the text', () => {
    // Act
    const { content, missing } = fillPayslipTemplate(DEFAULT_MESSAGE_TEMPLATES.payslip, { ...values, replyBy: '' });

    // Assert
    expect(missing).toEqual(['{Hạn thắc mắc}']);
    expect(content.callout).toContain('{Hạn thắc mắc}');
  });

  it.each([
    ['2026-11-30T03:00:00.000Z', '01/12/2026'],
    ['2026-11-30T18:30:00.000Z', '02/12/2026'],
    ['2026-12-31T10:00:00.000Z', '01/01/2027'],
  ])('should set the last day for questions to the day after %s in Vietnam', (now, replyBy) => {
    // Act
    const day = payslipReplyByOf(new Date(now));

    // Assert
    expect(day).toBe(replyBy);
  });

  it('should not tell an employee that they applied for a job', () => {
    // Arrange
    const { content } = fillPayslipTemplate(DEFAULT_MESSAGE_TEMPLATES.payslip, values);

    // Act
    const text = renderMailText(content, details);
    const html = renderMailHtml(content, details);

    // Assert
    expect(text).not.toContain('ứng tuyển tại');
    expect(html).not.toContain('ứng tuyển tại');
    expect(html).toContain('PHIẾU LƯƠNG');
    expect(text).toContain('Thư này chỉ dành cho người nhận.');
  });

  it('should address the Outlook compose link to the employee with the filled subject', () => {
    // Arrange
    const { content } = fillPayslipTemplate(DEFAULT_MESSAGE_TEMPLATES.payslip, values);

    // Act
    const url = new URL(outlookComposeUrl('nv01@example.com', content.subject));

    // Assert
    expect(url.searchParams.get('to')).toBe('nv01@example.com');
    expect(url.searchParams.get('subject')).toBe('[Top Flow] Phiếu lương tháng 10/2026 - Người Thử A');
  });

  it('should offer the payslip on Mẫu thư but not among the letters to a candidate', () => {
    // Assert
    expect(TEMPLATE_KEYS).toContain('payslip');
    expect(APPLICANT_TEMPLATE_KEYS).not.toContain('payslip');
    expect(placeholderTokensFor('payslip')).toEqual(
      expect.arrayContaining(['{Họ tên}', '{Tháng}', '{Ngày trả}', '{Thực nhận}', '{Hạn thắc mắc}']),
    );
    expect(placeholderTokensFor('call')).toContain('{Tên ứng viên}');
  });

  it('should name the file of one person after the month and the code', () => {
    // Assert
    expect(payslipFileName('2026-10', 'NV01')).toBe('Phieu-luong-2026-10-NV01.xlsx');
    expect(payslipFileName('2026-10', 'NV 01/a')).toBe('Phieu-luong-2026-10-NV-01-a.xlsx');
  });
});
