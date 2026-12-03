# Statische Apache-container voor het interactieve HydroSim PERA-architectuurmodel.
FROM httpd:2.4

# UTF-8 afdwingen (Nederlandse tekens/symbolen) en revalidatie afdwingen zodat de
# browser nooit een verouderde css/js serveert na een wijziging.
RUN sed -i 's/^#\(LoadModule headers_module\)/\1/' /usr/local/apache2/conf/httpd.conf \
 && printf '\nAddDefaultCharset utf-8\nAddType "text/css; charset=utf-8" .css\nAddType "application/javascript; charset=utf-8" .js\n<FilesMatch "\\.(html|css|js)$">\n  Header set Cache-Control "no-cache, must-revalidate"\n</FilesMatch>\n' \
    >> /usr/local/apache2/conf/httpd.conf

# De gesplitste web-app (index.html + css/ + js/) wordt de document root.
COPY webapp/ /usr/local/apache2/htdocs/

EXPOSE 80
