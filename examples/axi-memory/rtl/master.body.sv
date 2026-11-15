reg write_done=0;
// Deterministic synthesizable traffic generator. Writes a seeded pattern, waits
// for B, reads it back, checks every beat/ID/response/LAST, then reports completion.
localparam IDLE=0, WRITE=1, RESPONSE=2, READ_ADDR=3, READ_DATA=4, DONE=5;
reg [2:0] state=IDLE;
reg aw_pending=0;
reg [7:0] write_beat=0,read_beat=0,len_q=0;
reg [15:0] addr_q=0;
reg [31:0] seed_q=0;
reg failed_q=0;
assign done=(state==DONE);
assign failed=failed_q;
assign m_axi_awid=0;assign m_axi_awaddr=addr_q;assign m_axi_awlen=len_q;
assign m_axi_awsize=2;assign m_axi_awburst=1;assign m_axi_awlock=0;
assign m_axi_awcache=0;assign m_axi_awprot=0;assign m_axi_awqos=0;assign m_axi_awregion=0;
assign m_axi_awvalid=(state==WRITE && aw_pending);
assign m_axi_wdata=seed_q ^ {24'b0,write_beat};assign m_axi_wstrb=4'hf;
assign m_axi_wlast=(write_beat==len_q);assign m_axi_wvalid=(state==WRITE && !write_done);
assign m_axi_bready=(state==RESPONSE);
assign m_axi_arid=0;assign m_axi_araddr=addr_q;assign m_axi_arlen=len_q;
assign m_axi_arsize=2;assign m_axi_arburst=1;assign m_axi_arlock=0;
assign m_axi_arcache=0;assign m_axi_arprot=0;assign m_axi_arqos=0;assign m_axi_arregion=0;
assign m_axi_arvalid=(state==READ_ADDR);assign m_axi_rready=(state==READ_DATA);
always @(posedge clk or posedge rst) begin
  if(rst) begin state<=IDLE;aw_pending<=0;write_done<=0;write_beat<=0;read_beat<=0;failed_q<=0;addr_q<=0;len_q<=0;seed_q<=0;end
  else case(state)
    IDLE: if(start) begin
      addr_q<=base_addr;len_q<=burst_len;seed_q<=seed;write_beat<=0;read_beat<=0;aw_pending<=1;write_done<=0;failed_q<=0;
      if(burst_len>15 || base_addr[1:0]!=0 || ({1'b0,base_addr}+(({9'b0,burst_len}+17'd1)<<2))>4096) begin failed_q<=1;state<=DONE;end
      else state<=WRITE;
    end
    WRITE: begin
      if(m_axi_awvalid && m_axi_awready) aw_pending<=0;
      if(m_axi_wvalid && m_axi_wready) begin
        if(write_beat==len_q) write_done<=1;else write_beat<=write_beat+8'd1;
      end
      if(!aw_pending && write_done) state<=RESPONSE;
    end
    RESPONSE: if(m_axi_bvalid) begin
      if(m_axi_bresp!=0 || m_axi_bid!=0) failed_q<=1;
      state<=READ_ADDR;
    end
    READ_ADDR: if(m_axi_arready) state<=READ_DATA;
    READ_DATA: if(m_axi_rvalid) begin
      if(m_axi_rresp!=0 || m_axi_rid!=0 || m_axi_rdata!=(seed_q^{24'b0,read_beat}) || m_axi_rlast!=(read_beat==len_q))failed_q<=1;
      if(read_beat==len_q)state<=DONE;else read_beat<=read_beat+8'd1;
    end
    DONE: if(!start)state<=IDLE;
    default:state<=IDLE;
  endcase
end
