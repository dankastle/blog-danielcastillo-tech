---
title: "Importar certificado SSL de IIS e implementarlo en un WebServer Linux"
pubDate: 2015-06-20T01:16:00.011Z
tags: []
legacyUrl: "https://blog.danielcastillo.tech/2015/06/este-articulo-como-implementar-en-un.html"
draft: false
---

  

[![](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjmIFKdMwB4KDl0iWdbNpPovEMh3l_ta9K7Y5UWMU8KR1QtbTbLjay5gCwm2dofk4U3NDXGB-kJw7jpWfBkMqqSxiI8fKC5090mlxY8BqgzWI_QKNM2GQUaVNt8dJwbneF-trNHN-3rYHM/s400/LinWin.png)](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjmIFKdMwB4KDl0iWdbNpPovEMh3l_ta9K7Y5UWMU8KR1QtbTbLjay5gCwm2dofk4U3NDXGB-kJw7jpWfBkMqqSxiI8fKC5090mlxY8BqgzWI_QKNM2GQUaVNt8dJwbneF-trNHN-3rYHM/s1600/LinWin.png)

  

  

Este artículo pretende explicar como implementar en un servidor Linux de la familia Redhat (Redhat, CentOS, Fedora, etc) un certificado wildcard SSL originalmente expedido e instalado en un WebServer IIS.  

**Pre-requisitos.  
**Debemos exportar el conjunto de certificados (en formato .pfx) que ya están instalados en el IIS y copiarlos a nuestra maquina Linux:

  

[![](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEh-cJYtTPoIrRN7GH5ryCkVw5jrNiHFWWwes1xKGwqfT_H0wEfxb1fAP4U4o3sGuk8gj-2Tr2n-5nKEKdvDZOEwP-WGZIjt_25WyY9xGOpJhRhOhyphenhyphenaBhHi6A_UsduDZIO6tvAAe9i2QBFc/s640/im1.png)](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEh-cJYtTPoIrRN7GH5ryCkVw5jrNiHFWWwes1xKGwqfT_H0wEfxb1fAP4U4o3sGuk8gj-2Tr2n-5nKEKdvDZOEwP-WGZIjt_25WyY9xGOpJhRhOhyphenhyphenaBhHi6A_UsduDZIO6tvAAe9i2QBFc/s1600/im1.png)  
  
  

#### Instalación y Configuración.

1\. Instalamos el modulo de criptografía de Apache:

```
[root@ldapclt ~]# yum -y install mod_ssl
```

2\. Extraer el certificado y el key:

```
[root@linuxhost ~]# openssl pkcs12 -in example.com.pfx -clcerts -nokeys -out <host>.example.com.cer
```
```
[root@linuxhost ~]# openssl pkcs12 -in example.com.pfx -nocerts -nodes -out <host>.example.com.key
```

  
  

3\. Copiamos los archivos resultantres en sus respectivas ubicaciones:

```
[root@linuxhost ~]# rsync -av <host>.example.com.cer /etc/pki/tls/certs/
```
```
[root@linuxhost ~]# rsync -av <host>.example.com.key /etc/pki/tls/private/
```

  

4\. Editamos el archivo /etc/httpd/conf.d/ssl.conf de tal suerte que declaremos que es un

 wildcard:

  

[![](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhsVv0vk8Hh0BYP756CYkfTnS0gyVRw5dJbgMcp6R8RtZIDfNdxmwbDalgIgEFQI2espEt7X_vCPqloY38M7jL05m_DD9hSTlpD_5tU-sOFqbF1i7zu6AtH6oxae_etVTpg_22FWknOMlo/s640/im2.png)](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhsVv0vk8Hh0BYP756CYkfTnS0gyVRw5dJbgMcp6R8RtZIDfNdxmwbDalgIgEFQI2espEt7X_vCPqloY38M7jL05m_DD9hSTlpD_5tU-sOFqbF1i7zu6AtH6oxae_etVTpg_22FWknOMlo/s1600/im2.png)

  

  

  

  

  

  

5\. También en este archivo nos aseguramos que estén las rutas al certificado y el key:

  

[![](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEikn38lEV1Kr_3XnatfpZYg1RibhDH4G0YXttuDvRPa7XsbppMYoYOa8jWQtY0aW1C_xh9ajNR_JcsD8KIsMZHRLe_oEZwYhCXelBaPKugR0Ut6yX8AY6Ml9EQucj1QogVDxmFOZkJt-lI/s1600/im3.png)](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEikn38lEV1Kr_3XnatfpZYg1RibhDH4G0YXttuDvRPa7XsbppMYoYOa8jWQtY0aW1C_xh9ajNR_JcsD8KIsMZHRLe_oEZwYhCXelBaPKugR0Ut6yX8AY6Ml9EQucj1QogVDxmFOZkJt-lI/s1600/im3.png)

  

  

  

  

  

  

  

  

  

6\. En adelante el <virtualhost> no lo vamos a seguir configurando en el archivo httpd.conf

 si no en el archivo ssl.conf.Si nuestro hosting está en la ubicación estándar (/var/www/html)

  

7\. Restauramos la configuración default de SELinux

```
[root@linuxhost ~]#restorecon -R /var/www/html/*
```

  

8\. Habilitamos SELinux

```
[root@linuxhost ~]#setenforce 1
```

  

9\. Creamos una excepción para IPTABLES 

```
[root@linuxhost ~]#iptables -A INPUT -p tcp -M state --state NEW -m tcp --dport 443 -J ACCEPT
```

  

10\. Reiniciamos Apache 

```
[root@linuxhost ~]#/etc/init.d/httpd restart
```

  

  

**Pruebas.**

  

En este punto ya podemos ver el certificado funcionando en nuestro sitio cuando lo 

invocamos por "https"

  

[![](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEh9OiqBLfaxgBFDGwRbSUu5OliPIqUk1WpOEPuf77esXctwz7P5WZKGS71hT1ilbu0PA-jRjsQu8xUiapqfXFwUn0v-c5cxmuwVSAI0pyl-WCD39ut5WYUXM5eFv732FQ2xucT-Ls4b4kg/s1600/im4.png)](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEh9OiqBLfaxgBFDGwRbSUu5OliPIqUk1WpOEPuf77esXctwz7P5WZKGS71hT1ilbu0PA-jRjsQu8xUiapqfXFwUn0v-c5cxmuwVSAI0pyl-WCD39ut5WYUXM5eFv732FQ2xucT-Ls4b4kg/s1600/im4.png)

  

  

  

[![](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhMAdlAz-cy5cvPlVrCxDwON5Q-Iu1d_Gu2pte15CLSDreozwmkBJb_z0cvJL8sAFAm1vgvP7W3DfcvsDNo7gtG2ujpFtYK8nNozUHnRtHMwk9DS8BKhsRBR73Wa4We80qzxfPxa1vPCTE/s1600/im5.png)](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEhMAdlAz-cy5cvPlVrCxDwON5Q-Iu1d_Gu2pte15CLSDreozwmkBJb_z0cvJL8sAFAm1vgvP7W3DfcvsDNo7gtG2ujpFtYK8nNozUHnRtHMwk9DS8BKhsRBR73Wa4We80qzxfPxa1vPCTE/s1600/im5.png)

  

  

  

  

  

  

  

  

  

  

  

  

  

  

  

  

  

  

  

  

  

  

**Bonus Track.**

  

Podemos configurar el apache para que redireccione todos los requerimientos que lleguen 

al sitio por "http" al "https" dentro de la etiqueta <Directory> añadimos las siguientes lineas (esto si en el httpd.conf):

```
RewriteEngine On
```
```
RewriteCond %{HTTPS} off
RewriteRule (.*) https://%{HTTP_HOST}%{REQUEST_URI}
```

  

[![](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEi1dNTL_HbkeYJNPX2YIqTKbovO14ytHp8c5B2IAODLXmypXRenLX_lxi6N_a0QF7tKUN_UN7djHajIyU1VtIW68OJQ3dBFeV36qaKhub2vj1Nb3bMYhD4Q-F6FbqPvOsHf09Q4ebmrXbc/s1600/im6.png)](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEi1dNTL_HbkeYJNPX2YIqTKbovO14ytHp8c5B2IAODLXmypXRenLX_lxi6N_a0QF7tKUN_UN7djHajIyU1VtIW68OJQ3dBFeV36qaKhub2vj1Nb3bMYhD4Q-F6FbqPvOsHf09Q4ebmrXbc/s1600/im6.png)

  

  

  

  

  

  

  

  

  

Finalmente reiniciamos Apache.

```
[root@linuxhost ~]#/etc/init.d/httpd restart
```
