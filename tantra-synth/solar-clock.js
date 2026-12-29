/* Approximate solar position: NOAA General Solar Position Calculations.
   https://gml.noaa.gov/grad/solcalc/solareqns.PDF
   Fixed city: Saint Petersburg, 59.9343 N, 30.3351 E. No geolocation/network. */
'use strict';
class SolarClock {
  static day = 86400000;
  static latitude = 59.9343;
  static longitude = 30.3351;
  static terms(date) {
    const year = date.getUTCFullYear();
    const days = (Date.UTC(year+1,0,1)-Date.UTC(year,0,1))/this.day;
    const ordinal = (Date.UTC(year,date.getUTCMonth(),date.getUTCDate())-Date.UTC(year,0,1))/this.day+1;
    const hour = date.getUTCHours()+date.getUTCMinutes()/60+date.getUTCSeconds()/3600;
    const g = 2*Math.PI/days*(ordinal-1+(hour-12)/24);
    return {
      equation:229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g)),
      declination:.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g)
    };
  }
  static position(ms) {
    const d = new Date(ms), t = this.terms(d), r = Math.PI/180;
    const minutes=d.getUTCHours()*60+d.getUTCMinutes()+d.getUTCSeconds()/60+d.getUTCMilliseconds()/60000;
    const solar=((minutes+t.equation+4*this.longitude)%1440+1440)%1440;
    const hour=(solar/4-180)*r, lat=this.latitude*r;
    const sine=Math.sin(lat)*Math.sin(t.declination)+Math.cos(lat)*Math.cos(t.declination)*Math.cos(hour);
    return { altitude:Math.asin(Math.max(-1,Math.min(1,sine)))/r, rising:solar<720,
      maximum:90-Math.abs(this.latitude-t.declination/r) };
  }
  static events(ms) {
    // Calendar date in Saint Petersburg (UTC+3), independent of device zone.
    const local=new Date(ms+3*3600000);
    const midnight=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate());
    const t=this.terms(new Date(midnight+12*3600000)), r=Math.PI/180, lat=this.latitude*r;
    const cosine=(Math.cos(90.833*r)-Math.sin(lat)*Math.sin(t.declination))/(Math.cos(lat)*Math.cos(t.declination));
    const angle=Math.acos(Math.max(-1,Math.min(1,cosine)))/r;
    const noon=midnight+(720-4*this.longitude-t.equation)*60000;
    return { sunrise:noon-angle*4*60000, sunset:noon+angle*4*60000, noon };
  }
}
