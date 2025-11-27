import React, { useEffect, useRef, memo } from 'react';

function TradingViewWidget() {
   const container = useRef<HTMLDivElement>(null);

   useEffect(() => {
      if (!container.current) return;

      // Clear any existing content
      container.current.innerHTML = '';

      const script = document.createElement('script');
      script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js';
      script.type = 'text/javascript';
      script.async = true;
      script.innerHTML = `
      {
        "symbols": [
          {
            "proName": "IDX:BBRI",
            "title": "BBRI"
          },
          {
            "proName": "IDX:BMRI",
            "title": "BMRI"
          },
          {
            "proName": "IDX:BBCA",
            "title": "BBCA"
          },
          {
            "proName": "IDX:BBNI",
            "title": "BBNI"
          },
          {
            "proName": "IDX:CUAN",
            "title": "CUAN"
          },
          {
            "proName": "IDX:CDIA",
            "title": "CDIA"
          },
          {
            "proName": "IDX:ANTM",
            "title": "ANTM"
          },
          {
            "proName": "IDX:ADRO",
            "title": "ADRO"
          }
        ],
        "colorTheme": "dark",
        "locale": "en",
        "largeChartUrl": "",
        "isTransparent": false,
        "showSymbolLogo": true,
        "displayMode": "adaptive"
      }`;

      container.current.appendChild(script);

      // Cleanup function
      return () => {
         if (container.current) {
            container.current.innerHTML = '';
         }
      };
   }, []);

   return (
      <div className="tradingview-widget-container w-full" ref={container}>
         <div className="tradingview-widget-container__widget"></div>
         <div className="tradingview-widget-copyright text-xs text-gray-500 text-center py-1">
            <a href="https://www.tradingview.com/markets/" rel="noopener nofollow" target="_blank" className="text-blue-600 hover:text-blue-700">
               <span className="blue-text">Ticker tape</span>
            </a>
            <span className="trademark"> by TradingView</span>
         </div>
      </div>
   );
}

export default memo(TradingViewWidget);
