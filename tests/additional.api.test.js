import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {startServer} from './server-helper.js';

function localIsoDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

describe('Additional Booking API coverage', () => {
  let server;

  before(async () => {
    server = await startServer();
  });

  after(async () => {
    await server.stop();
  });

  it('GET /api/rooms without date returns rooms without bookedSlots, and with date excludes cancelled slots and sorts ascending', async () => {
    const noDateRes = await server.api('/api/rooms');
    assert.equal(noDateRes.status, 200);
    assert.ok(Array.isArray(noDateRes.body));
    assert.equal(noDateRes.body.length, 3);
    for (const room of noDateRes.body) {
      assert.equal('bookedSlots' in room, false);
    }

    const targetDate = '2030-08-15';
    await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Họp chiều',
        date: targetDate,
        startTime: '14:00',
        endTime: '15:00',
      }),
    });
    await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Họp sáng',
        date: targetDate,
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Họp sẽ hủy',
        date: targetDate,
        startTime: '11:00',
        endTime: '12:00',
      }),
    });

    const list = (await server.api('/api/bookings?owner=Nam')).body;
    const toCancel = list.find((b) => b.title === 'Họp sẽ hủy' && b.date === targetDate);
    assert.ok(toCancel);
    await server.api(`/api/bookings/${toCancel.id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'single'}),
    });

    const withDateRes = await server.api(`/api/rooms?date=${targetDate}`);
    assert.equal(withDateRes.status, 200);
    const room1 = withDateRes.body.find((r) => r.id === 1);
    assert.deepEqual(room1.bookedSlots, [
      {startTime: '09:00', endTime: '10:00'},
      {startTime: '14:00', endTime: '15:00'},
    ]);
  });

  it('POST /api/bookings rejects empty/whitespace owner with 400', async () => {
    const res = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: '   ',
        title: 'Họp thiếu người đặt',
        date: '2030-08-16',
        startTime: '09:00',
        endTime: '10:00',
      }),
    });
    assert.equal(res.status, 400);
    assert.ok(res.body.error);
  });

  it('POST /api/bookings rejects weeks > 12 or non-integer weeks with 400, and returns 409 when all weeks conflict', async () => {
    for (const badWeeks of [13, 2.5]) {
      const res = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 2,
          owner: 'Nam',
          title: 'Lặp sai số tuần',
          date: '2030-09-01',
          startTime: '09:00',
          endTime: '10:00',
          repeatWeekly: true,
          weeks: badWeeks,
        }),
      });
      assert.equal(res.status, 400);
      assert.ok(res.body.error);
    }

    // Book both weeks first
    for (const d of ['2030-09-01', '2030-09-08']) {
      const r = await server.api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          roomId: 2,
          owner: 'Hà',
          title: `Chặn ${d}`,
          date: d,
          startTime: '09:00',
          endTime: '10:00',
        }),
      });
      assert.equal(r.status, 201);
    }

    const allConflictRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 2,
        owner: 'Nam',
        title: 'Lặp trùng hết',
        date: '2030-09-01',
        startTime: '09:00',
        endTime: '10:00',
        repeatWeekly: true,
        weeks: 2,
        skipConflicts: true,
      }),
    });
    assert.equal(allConflictRes.status, 409);
    assert.equal(allConflictRes.body.error, 'Tất cả các tuần được chọn đều đã có lịch đặt');
  });

  it('POST /api/bookings/:id/cancel with empty body cancels single booking and re-cancelling is idempotent', async () => {
    const createRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 3,
        owner: 'Nam',
        title: 'Hủy bằng POST',
        date: '2030-09-10',
        startTime: '10:00',
        endTime: '11:00',
      }),
    });
    assert.equal(createRes.status, 201);

    const target = (await server.api('/api/bookings?owner=Nam')).body.find(
      (b) => b.title === 'Hủy bằng POST' && b.date === '2030-09-10',
    );
    assert.ok(target);

    const firstCancel = await server.api(`/api/bookings/${target.id}/cancel`, {
      method: 'POST',
    });
    assert.equal(firstCancel.status, 200);
    assert.equal(firstCancel.body.status, 'cancelled');
    assert.deepEqual(firstCancel.body.cancelledIds, [target.id]);

    const secondCancel = await server.api(`/api/bookings/${target.id}/cancel`, {
      method: 'POST',
    });
    assert.equal(secondCancel.status, 200);
    assert.equal(secondCancel.body.status, 'cancelled');
    assert.deepEqual(secondCancel.body.cancelledIds, []);
  });

  it('PATCH /api/bookings/:id/cancel with scope=following returns 409 when all remaining occurrences have started or passed', async () => {
    const startDate = localIsoDate(-14);
    const seriesRes = await server.api('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: 1,
        owner: 'Nam',
        title: 'Chuỗi quá khứ hoàn toàn',
        date: startDate,
        startTime: '00:00',
        endTime: '23:59',
        repeatWeekly: true,
        weeks: 2,
      }),
    });
    assert.equal(seriesRes.status, 201);

    const occurrences = (await server.api('/api/bookings?owner=Nam')).body.filter(
      (b) => b.seriesId === seriesRes.body.seriesId,
    );
    assert.equal(occurrences.length, 2);

    const res = await server.api(`/api/bookings/${occurrences[0].id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({scope: 'following'}),
    });
    assert.equal(res.status, 409);
    assert.equal(res.body.error, 'Không thể hủy lịch đã bắt đầu hoặc đã qua');
  });

  it('PATCH /api/bookings/:id/reschedule returns 400 on broken JSON and unknown /api/* routes return 404', async () => {
    const badJson = await server.api('/api/bookings/1/reschedule', {
      method: 'PATCH',
      body: '{invalid',
    });
    assert.equal(badJson.status, 400);
    assert.ok(badJson.body.error);

    const notFound = await server.api('/api/unknown-endpoint');
    assert.equal(notFound.status, 404);
    assert.equal(notFound.body.error, 'Không tìm thấy');
  });
});
