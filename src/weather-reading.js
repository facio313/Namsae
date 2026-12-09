import {icon,weatherIcon} from './icons.js';

export function weatherReading(conditions){
  const {hour,minute,temperature,weatherId,weather,humidity}=conditions;
  const clock=[hour,minute].map(n=>String(n).padStart(2,'0')).join(':');
  return '<div class="weather-reading"><div class="weather-symbol">'+icon(weatherIcon[weatherId])+'</div>'+
    '<div><small><time datetime="'+clock+'">'+clock+'</time> 현재</small><strong>'+weather+' · <span class="weather-temperature">'+temperature+'°C</span></strong></div>'+
    '<dl><dt>습도</dt><dd>'+humidity+'%</dd></dl></div>';
}

export function daybookRows(days){
  return '<ol class="daybook-rows">'+days.map(({date,weatherId,weather,readings})=>
    '<li><span class="daybook-date">'+date+'</span><strong>'+icon(weatherIcon[weatherId])+weather+'</strong>'+
    '<dl>'+readings.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')+'</dl></li>'
  ).join('')+'</ol>';
}
