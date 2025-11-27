import React, { useEffect, useRef, memo, useState } from 'react';

function TradingViewWidget() {
   const container = useRef<HTMLDivElement>(null);
   const [isVisible, setIsVisible] = useState(false);
   const observerRef = useRef<IntersectionObserver | null>(null);

   // Lazy load: hanya load widget saat visible di viewport
   useEffect(() => {
      if (!container.current) return;

      // Intersection Observer untuk lazy loading
      observerRef.current = new IntersectionObserver(
         (entries) => {
            entries.forEach((entry) => {
               if (entry.isIntersecting && !isVisible) {
                  setIsVisible(true);
                  // Disconnect setelah visible untuk hemat resource
                  if (observerRef.current) {
                     observerRef.current.disconnect();
                  }
               }
            });
         },
         {
            rootMargin: '100px', // Load 100px sebelum masuk viewport
         }
      );

      observerRef.current.observe(container.current);

      return () => {
         if (observerRef.current) {
            observerRef.current.disconnect();
         }
      };
   }, [isVisible]);

   // Load script hanya saat visible
   useEffect(() => {
      if (!isVisible || !container.current) return;

      // Clear any existing content
      container.current.innerHTML = '';

      const script = document.createElement('script');
      script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js';
      script.type = 'text/javascript';
      script.async = true;
      script.defer = true; // Defer untuk tidak block rendering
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
          },
          {
            "proName": "IDX:BBCA",
            "title": "BBCA"
          },
          {
            "proName": "IDX:BBNI",
            "title": "BBNI"
          }
        ],
        "colorTheme": "light",
        "locale": "en",
        "largeChartUrl": "",
        "isTransparent": false,
        "showSymbolLogo": true,
        "displayMode": "adaptive"
      }`;

      container.current.appendChild(script);

      // Note: WebSocket errors from TradingView are normal and don't affect widget functionality
      // The widget will still display data, just without real-time updates
      // These errors are from TradingView's external service and can be safely ignored

      // Cleanup function
      return () => {
         if (container.current) {
            container.current.innerHTML = '';
         }
      };
   }, [isVisible]);

   return (
      <div className="tradingview-widget-container w-full overflow-hidden" ref={container} style={{ minHeight: '46px' }}>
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
