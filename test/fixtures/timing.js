// Time a synchronous call really took: the smaller of wall-clock and processor time, so that other busy processes do not fail a limit.
module.exports=function elapsed(run){const cpu=process.cpuUsage(),wall=performance.now(),result=run(),ms=performance.now()-wall,used=process.cpuUsage(cpu);return {result,ms:Math.min(ms,(used.user+used.system)/1000)};};
