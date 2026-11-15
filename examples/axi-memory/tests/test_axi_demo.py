"""Independent AXI models verify the fixed demo operating profile.

The test runner invokes one boundary per run and retains observations separately
from pass/fail. A caught injected error is a test of detection, not a proof.
"""
import itertools
import json
import os
import random
from pathlib import Path

import cocotb
from cocotb.clock import Clock
from cocotb.triggers import ClockCycles, RisingEdge, Timer, with_timeout
from cocotbext.axi import AxiBus, AxiMaster, AxiRam

OBSERVED = set()

async def clocks_and_reset(dut, dual=False):
    src = dut.s_clk if dual else dut.clk
    rst = dut.s_rst if dual else dut.rst
    rst.value = 1
    if dual:
        dut.m_rst.value = 1
    cocotb.start_soon(Clock(src, 10, unit="ns").start())
    if dual:
        async def dst_clock():
            await Timer(int(os.environ.get("AXI_PHASE_NS", "3")), unit="ns")
            await Clock(dut.m_clk, int(os.environ.get("AXI_MEMORY_PERIOD_NS", "14")), unit="ns").start()
        cocotb.start_soon(dst_clock())
    await ClockCycles(src, 8)
    # Deassert away from sampling edge, after both domains have seen reset.
    await Timer(1, unit="ns")
    rst.value = 0
    if dual:
        await ClockCycles(dut.m_clk, 2)
        await Timer(1, unit="ns")
        dut.m_rst.value = 0
    await ClockCycles(src, 12)

async def periodic_stalls(dut, clock):
    for cycle in itertools.count():
        await RisingEdge(clock)
        await Timer(1, unit="ns")
        # Every channel has finite stalls and finite opportunities to advance.
        dut.stall.value = sum((int((cycle+j*2)%11 < 3) << j) for j in range(5))


def pause_models(master, ram=None):
    for index, channel in enumerate([master.write_if.aw_channel, master.write_if.w_channel,
                                    master.write_if.b_channel, master.read_if.ar_channel,
                                    master.read_if.r_channel]):
        channel.set_pause_generator(itertools.cycle([1]*(index+1)+[0]*4))
    if ram:
        for index, channel in enumerate([ram.write_if.aw_channel,ram.write_if.w_channel,
                                        ram.write_if.b_channel,ram.read_if.ar_channel,ram.read_if.r_channel]):
            channel.set_pause_generator(itertools.cycle([0]*3+[1]*(index+1)))

async def transactions(master, rnd, check_errors=False):
    # Initialize all checked bytes through the interface. Never rely on power-up RAM contents.
    for beats in range(1,17):
        addr=(beats-1)*128
        payload=bytes(rnd.randrange(256) for _ in range(beats*4))
        result=await master.write(addr,payload,awid=0,size=2)
        assert int(result.resp)==0, f"write response {result.resp}"
        result=await master.read(addr,len(payload),arid=0,size=2)
        assert int(result.resp)==0
        assert result.data==payload, f"data mismatch in {beats}-beat burst"
        OBSERVED.add(f"burst_{beats}_beats")
    await master.write(0x900,b'\x10\x20\x30\x40',awid=0,size=2)
    await master.write(0x900,b'\x99\x88\x77',awid=0,size=2)
    assert (await master.read(0x900,4,arid=0,size=2)).data==b'\x99\x88\x77\x40'
    OBSERVED.add('partial_strobe_preserves_byte')
    # One read and one write in flight concurrently at disjoint addresses.
    write=cocotb.start_soon(master.write(0xa00,b'parallel',awid=0,size=2))
    read=cocotb.start_soon(master.read(0x900,4,arid=0,size=2))
    assert (await read).data==b'\x99\x88\x77\x40'
    assert int((await write).resp)==0
    OBSERVED.add('concurrent_read_write')
    if check_errors:
        assert int((await master.write(0x1000,b'bad!',awid=0,size=2)).resp)==2
        assert int((await master.read(0x1000,4,arid=0,size=2)).resp)==2
        OBSERVED.add('out_of_range_slverr')

async def reset_epoch(dut, master, ram=None):
    # Start a long in-flight write, then reset both domains. Discard its completion
    # and reinitialize checked addresses. Partial writes are not assumed rolled back.
    pending=cocotb.start_soon(master.write(0xb00,bytes(range(64)),awid=0,size=2))
    # Confirm a real accepted request before resetting; merely queueing a BFM
    # operation would not establish a reset-during-traffic scenario.
    while True:
        await RisingEdge(dut.s_clk)
        if int(dut.s_axi_awvalid.value) and int(dut.s_axi_awready.value):
            break
    await ClockCycles(dut.s_clk,2)
    dut.s_rst.value=1;dut.m_rst.value=1
    await ClockCycles(dut.s_clk,15)
    pending.cancel()
    await Timer(1,unit='ns');dut.s_rst.value=0
    await ClockCycles(dut.m_clk,2)
    await Timer(1,unit='ns');dut.m_rst.value=0
    await ClockCycles(dut.s_clk,15)
    await master.write(0xb00,b'new epoch' + bytes(3),awid=0,size=2)
    assert (await master.read(0xb00,12,arid=0,size=2)).data==b'new epoch' + bytes(3)
    OBSERVED.add('coordinated_reset_recovery')

async def master_job(dut, clock, address, beats, seed, expect_failed=False):
    dut.base_addr.value=address;dut.burst_len.value=beats-1;dut.seed.value=seed;dut.start.value=1
    async def complete():
        while True:
            await RisingEdge(clock)
            if int(dut.done.value):break
    await with_timeout(complete(),100,'us')
    assert bool(int(dut.failed.value))==expect_failed
    dut.start.value=0
    await ClockCycles(clock,3)

async def exercise_boundary(dut):
    boundary=os.environ['AXI_BOUNDARY']
    rnd=random.Random(int(os.environ.get('AXI_SEED','1')))
    fault=os.environ.get('AXI_INJECT_FAULT','0')=='1'
    if hasattr(dut,'stall'):dut.stall.value=0
    if hasattr(dut,'inject_fault'):dut.inject_fault.value=int(fault)
    if hasattr(dut,'start'):dut.start.value=0;dut.base_addr.value=0;dut.burst_len.value=0;dut.seed.value=0
    if boundary in ('ram_unit','cdc_transport','transport_system'):
        dual=boundary!='ram_unit'
        clk=dut.s_clk if dual else dut.clk;rst=dut.s_rst if dual else dut.rst
        master=AxiMaster(AxiBus.from_prefix(dut,'s_axi'),clk,rst,max_burst_len=16)
        ram=AxiRam(AxiBus.from_prefix(dut,'m_axi'),dut.m_clk,dut.m_rst,size=65536) if boundary=='cdc_transport' else None
        pause_models(master,ram)
        await clocks_and_reset(dut,dual)
        if hasattr(dut,'stall'):cocotb.start_soon(periodic_stalls(dut,dut.m_clk if dual else clk))
        await transactions(master,rnd,check_errors=boundary!='cdc_transport')
        if dual:await reset_epoch(dut,master,ram)
        OBSERVED.add('independent_channel_pauses_enabled')
    elif boundary=='master_unit':
        ram=AxiRam(AxiBus.from_prefix(dut,'m_axi'),dut.clk,dut.rst,size=65536)
        for ch in [ram.write_if.aw_channel,ram.write_if.w_channel,ram.write_if.b_channel,ram.read_if.ar_channel,ram.read_if.r_channel]:
            ch.set_pause_generator(itertools.cycle([1,1,0,0,0]))
        await clocks_and_reset(dut)
        for beats in [1,2,8,16]:
            seed=rnd.randrange(2**32);await master_job(dut,dut.clk,0x100,beats,seed)
            assert ram.read(0x100,beats*4)==b''.join((seed^i).to_bytes(4,'little') for i in range(beats))
            OBSERVED.add(f'master_burst_{beats}_beats')
    elif boundary=='memory_system':
        await clocks_and_reset(dut,True)
        cocotb.start_soon(periodic_stalls(dut,dut.m_clk))
        for beats in [1,2,8,16]:
            # Fault injection deliberately expects a clean pass, making this an
            # actual failing verification run rather than a fabricated red badge.
            await master_job(dut,dut.s_clk,0x100,beats,rnd.randrange(2**32))
            OBSERVED.add(f'system_burst_{beats}_beats')
        dut.inject_fault.value=1
        await master_job(dut,dut.s_clk,0x100,8,123,expect_failed=True)
        OBSERVED.add('master_detects_corrupted_read_data')
    else:raise AssertionError(f'Unknown boundary {boundary}')


@cocotb.test(timeout_time=2000, timeout_unit='us')
async def verify_boundary(dut):
    try:
        await exercise_boundary(dut)
    finally:
        Path('observations.json').write_text(json.dumps({'observed_goals':sorted(OBSERVED)},indent=2)+'\n')
