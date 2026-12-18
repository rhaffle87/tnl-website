(function() {
        try {
          // --- Auto-Adaptive Favicon synced strictly with browser/OS prefers-color-scheme ---
          var darkMql = window.matchMedia("(prefers-color-scheme: dark)");
          function syncAdaptiveFavicon(isDark) {
            var targetHref = isDark ? "/favicon-white.svg?v=5" : "/favicon-dark.svg?v=5";
            var dynamicFavicon = document.querySelector('link[data-dynamic-favicon="true"]');
            if (!dynamicFavicon) {
              // Deactivate static conflicting svg links in DOM so dynamicFavicon is authoritative
              var staticSvgLinks = document.querySelectorAll('link[rel="icon"][type="image/svg+xml"]:not([data-dynamic-favicon="true"])');
              for (var i = 0; i < staticSvgLinks.length; i++) {
                staticSvgLinks[i].setAttribute("data-inactive-favicon", "true");
                staticSvgLinks[i].removeAttribute("rel");
              }

              dynamicFavicon = document.createElement("link");
              dynamicFavicon.setAttribute("rel", "icon");
              dynamicFavicon.setAttribute("type", "image/svg+xml");
              dynamicFavicon.setAttribute("data-dynamic-favicon", "true");
              document.head.appendChild(dynamicFavicon);
            }
            if (dynamicFavicon.getAttribute("href") !== targetHref) {
              dynamicFavicon.setAttribute("href", targetHref);
            }
          }

          syncAdaptiveFavicon(darkMql.matches);

          if (darkMql.addEventListener) {
            darkMql.addEventListener("change", function(e) {
              syncAdaptiveFavicon(e.matches);
            });
          } else if (darkMql.addListener) {
            darkMql.addListener(function(e) {
              syncAdaptiveFavicon(e.matches);
            });
          }

          // --- In-Page Theme & GSM Tokens initialization ---
          var stored = localStorage.getItem("tnl-theme");
          var isDark = stored === "dark" || (!stored && darkMql.matches);

          if (isDark) {
            document.documentElement.classList.add("dark");
            var meta = document.querySelector('meta[name="color-scheme"]');
            if (meta) meta.content = "dark";
          } else if (stored === "light") {
            document.documentElement.classList.remove("dark");
            var metaLight = document.querySelector('meta[name="color-scheme"]');
            if (metaLight) metaLight.content = "light";
          }

          window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function(e) {
            var cur = localStorage.getItem("tnl-theme");
            if (cur !== "dark" && cur !== "light") {
              document.documentElement.classList.toggle("dark", e.matches);
              var m = document.querySelector('meta[name="color-scheme"]');
              if (m) m.content = e.matches ? "dark" : "light";
            }
          });

          var tokensStr = localStorage.getItem("tnl-theme-tokens");
          if (tokensStr) {
            var t = JSON.parse(tokensStr);
            var root = document.documentElement;
            if (t.primary_color) root.style.setProperty("--gsm-primary", t.primary_color);
            if (t.emerald_color) root.style.setProperty("--gsm-emerald-light", t.emerald_color);
            if (t.obsidian_color) root.style.setProperty("--gsm-obsidian", t.obsidian_color);
            if (t.accent_color) root.style.setProperty("--gsm-accent", t.accent_color);
            if (t.accent_hover_color) root.style.setProperty("--gsm-accent-hover", t.accent_hover_color);
            if (t.color_tan_text) root.style.setProperty("--tnl-tan-text-light", t.color_tan_text);
            if (t.color_surface) root.style.setProperty("--tnl-surface-light", t.color_surface);
            if (t.color_border) root.style.setProperty("--tnl-border-light", t.color_border);
            if (t.color_body) root.style.setProperty("--tnl-body-light", t.color_body);
            if (t.color_green_hover) root.style.setProperty("--tnl-green-hover", t.color_green_hover);
          }
        } catch {}
      })();
