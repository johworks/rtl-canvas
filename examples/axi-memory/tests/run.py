"""Cocotb backend adapter; called with an immutable input snapshot and run directory."""
import argparse
import json
import os
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

from cocotb_tools.runner import get_runner

parser=argparse.ArgumentParser()
parser.add_argument('--sim',choices=['verilator','icarus'],required=True)
parser.add_argument('--boundary',required=True)
parser.add_argument('--root',type=Path,required=True)
parser.add_argument('--output',type=Path,required=True)
parser.add_argument('--seed',type=int,default=1)
parser.add_argument('--period',type=int,default=14)
parser.add_argument('--phase',type=int,default=3)
parser.add_argument('--fault',action='store_true')
args=parser.parse_args()
root=args.root.resolve();out=args.output.resolve();out.mkdir(parents=True,exist_ok=True)
tops={'ram_unit':'axi_demo_ram','master_unit':'axi_demo_master','cdc_transport':'axi_demo_cdc','memory_system':'axi_demo_system','transport_system':'axi_demo_transport'}
rtl=root/'examples/axi-memory/rtl'
sources=[rtl/f'{name}.sv' for name in ['axi_demo_ram','axi_demo_master','axi_demo_cdc','axi_demo_transport','axi_demo_system']]+[root/'vendor/verilog-axis/axis_async_fifo.v']
runner=get_runner(args.sim)
result={'execution':'error','outcome':'unknown','tests':[]}
try:
    runner.build(sources=sources,hdl_toplevel=tops[args.boundary],build_dir=out/'build',always=True,waves=True,build_args=['-Wno-fatal'] if args.sim=='verilator' else [],timescale=('1ns','1ps'))
    os.environ['PYTHONPATH']=str(Path(__file__).parent)+os.pathsep+os.environ.get('PYTHONPATH','')
    sys.path.insert(0,str(Path(__file__).parent))
    result_path=runner.test(hdl_toplevel=tops[args.boundary],test_module='test_axi_demo',test_dir=out,build_dir=out/'build',results_xml='results.xml',waves=True,extra_env={'AXI_BOUNDARY':args.boundary,'AXI_SEED':str(args.seed),'AXI_MEMORY_PERIOD_NS':str(args.period),'AXI_PHASE_NS':str(args.phase),'AXI_INJECT_FAULT':str(int(args.fault)),'COCOTB_LOG_LEVEL':'WARNING'})
    tree=ET.parse(result_path)
    tests=[{'name':c.attrib.get('name','unknown'),'passed':c.find('failure') is None and c.find('error') is None and c.find('skipped') is None} for c in tree.iter('testcase')]
    result={'execution':'completed','outcome':'pass' if tests and all(t['passed'] for t in tests) else 'fail','tests':tests}
except BaseException as exc:
    # Some runner versions raise SystemExit on failed tests. Parse their real XML,
    # otherwise preserve an execution error instead of inferring a verification fail.
    xml=out/'results.xml'
    if xml.exists():
        tree=ET.parse(xml);tests=[{'name':c.attrib.get('name','unknown'),'passed':c.find('failure') is None and c.find('error') is None and c.find('skipped') is None} for c in tree.iter('testcase')]
        result={'execution':'completed','outcome':'pass' if tests and all(t['passed'] for t in tests) else 'fail','tests':tests}
    else:result['error']=str(exc)
finally:
    (out/'adapter-result.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result))
sys.exit(0 if result['outcome']=='pass' else 1)
