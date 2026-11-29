'use strict';

var assert = require('node:assert/strict');
var test = require('node:test');

var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');
var reports = require('../lib/reports');

test('invoice uses the same GST and total as the billed order', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 640, qty: 1 }];
  var billed = pricing.computeTotals(items, 'SAVE10');
  var invoiced = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

  assert.equal(invoiced.tax, billed.tax);
  assert.equal(invoiced.total, billed.total);
});

test('CURRENT BEHAVIOUR: order pricing applies SAVE10 to subtotal and calculates GST from HSN', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 600, qty: 1 }];

  var totals = pricing.computeTotals(items, 'SAVE10');

  assert.equal(totals.subtotal, 600);
  assert.equal(totals.discount, 60);
  assert.equal(totals.taxable, 540);
  assert.equal(totals.tax, 27);
  assert.equal(totals.cgst, 13.5);
  assert.equal(totals.sgst, 13.5);
  assert.equal(totals.total, 567);
  assert.equal(totals.lines[0].gstPercent, 5);
});

test('invoice uses the HSN GST slab when gstRate is absent', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 600, qty: 1 }];
  var billed = pricing.computeTotals(items, '');
  var invoiced = invoice.computeInvoiceFigures({ items: items, coupon: '' });

  assert.equal(billed.tax, 30);
  assert.equal(billed.total, 630);
  assert.equal(invoiced.rows[0].gstPercent, 5);
  assert.equal(invoiced.tax, billed.tax);
  assert.equal(invoiced.total, billed.total);
});

test('invoice applies the same coupon base and max discount as order pricing', function () {
  var items = [{ id: 2, name: 'Test item', price: 2000, qty: 1, gstRate: 5 }];
  var billed = pricing.computeTotals(items, 'SAVE10');
  var invoiced = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

  assert.equal(billed.discount, 150);
  assert.equal(billed.tax, 92.5);
  assert.equal(billed.total, 1942.5);
  assert.equal(invoiced.tax, billed.tax);
  assert.equal(invoiced.discount, billed.discount);
  assert.equal(invoiced.total, billed.total);
});

test('GST reconciliation matches the invoice to the billed HSN-priced order', function () {
  var items = [{ id: 1, name: 'Rice', hsn: '1006', price: 600, qty: 1 }];
  var billed = pricing.computeTotals(items, '');
  var db = {
    orders: [{
      id: 1001,
      date: '01/01/2022',
      customer: 'In-memory customer',
      status: 'completed',
      items: items,
      coupon: '',
      subtotal: billed.subtotal,
      discount: billed.discount,
      tax: billed.tax,
      total: billed.total
    }]
  };

  var reconciliation = reports.getGstReconciliation(db);
  var row = reconciliation.rows[0];
  var html = invoice.render(db.orders[0]);

  assert.equal(reconciliation.totalChecked, 1);
  assert.equal(reconciliation.mismatchCount, 0);
  assert.equal(row.ledgerTax, 30);
  assert.equal(row.invoiceTax, 30);
  assert.equal(row.ledgerTotal, 630);
  assert.equal(row.invoiceTotal, 630);
  assert.equal(row.delta, 0);
  assert.equal(row.matched, true);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});
