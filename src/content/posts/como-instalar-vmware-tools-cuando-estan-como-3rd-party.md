---
title: "Como instalar VMware Tools cuando estan como 3rd-party"
pubDate: 2015-06-12T12:45:00.004Z
tags: []
legacyUrl: "https://blog.danielcastillo.tech/2015/06/como-instalar-vmware-tools-cuando-estan.html"
draft: false
---

[![](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEi3NmdUFEJhTcLxb_1b-CBxj5GBkOgSn3ogRieK-z1QqBwDKVdOC2ajmdtwZP22Vr5QJZS4x_B71dEjx0bYbfckTd7W2pbDClB_40KBv-jzbJeIVYwMv-1U5nV_rkO_jDewflaJheyGRgU/w372-h209/vmware.jpg)](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEi3NmdUFEJhTcLxb_1b-CBxj5GBkOgSn3ogRieK-z1QqBwDKVdOC2ajmdtwZP22Vr5QJZS4x_B71dEjx0bYbfckTd7W2pbDClB_40KBv-jzbJeIVYwMv-1U5nV_rkO_jDewflaJheyGRgU/s1600/vmware.jpg)

  

  

En muchas oportunidades nos encontramos con que no podemos instalar/actualizar VMware Tools por que ya están instaladas en la maquina como un producto de terceros:  
  
[![](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEi6CvhfWz-WiOJVBzhMZ0jurtdZAM4_1xTNM0afP0Lkg8v59lzxsSk9KPa2CoqRgBnZDiexYr5TfxsGh1V4lvAZ6qX4y_r4QNICVw3XxgAf-U-FCyJNxgsglgxYDLbALxBeJvBq6jYetX8/s400/tools1.png)](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEi6CvhfWz-WiOJVBzhMZ0jurtdZAM4_1xTNM0afP0Lkg8v59lzxsSk9KPa2CoqRgBnZDiexYr5TfxsGh1V4lvAZ6qX4y_r4QNICVw3XxgAf-U-FCyJNxgsglgxYDLbALxBeJvBq6jYetX8/s1600/tools1.png)  
  
  

Se dice que esta instalada la versión OSP de VMware Tools, estos son Paquetes específicos del sistema operativo (OSP). Estas VMware Tools OSP se empaquetan utilizando los formatos y estándares de paquetes nativos, por ejemplo, rpm y deb, de los sistemas operativos invitados compatibles. OSP son una alternativa al mecanismo existente para instalar las herramientas de VMware desde el cliente de VI.

  
Si queremos instalar Vmware Tools de la manera tradicional (montando el ISO, compilando el con perl el .pl). haremos lo siguiente:

  
1\. Dentro de la MV buscamos y desinstalamos los rpm's:

  

```
[root@linuxhost ~]# for  i in `rpm -qa | grep vmware`; do echo removing $i; rpm -e $i --nodeps; done
removing vmware-open-vm-tools-kmod-8.0.0-164009.165940.el5
removing vmware-tools-nox-8.0.0-164009.165940.el5
removing vmware-open-vm-tools-common-8.0.0-164009.165940.el5
removing vmware-open-vm-tools-nox-8.0.0-164009.165940.el5
removing vmware-tools-common-8.0.0-164009.165940.el5
```

  

  

2\. Ahora podemos probar instalar las VMware Tools de la manera habitual:

```
[root@linuxhost ~]# mount /dev/cdrom /mnt/cdrom
```

  

3\. Extraemos los archivos:

```
[root@linuxhost ~]# tar -xzvf /mnt/cdrom/VMwareTools-9.4.10-2068191.tar.gz -C /tmp/
```

  

4\. Ejecutamos la instalación:

```
[root@linuxhost ~]# perl /tmp/vmware-tools-distrib/vmware-install.pl
```

  

5\. Luego de finalizar el asistente ya aparecen como "Running".

  

[![](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgGpj_BgUXDpUjFBaIU0C5_6GX6H3tm5jqgYQuOg4qIorBQuIIl3cUwr8vKV9uR3WKSY4xYTe4wiRAk-ein0Y5SSWfyhplmTtdJldm7z-rSq1dYRYKI2sWhf0nFWsY7ayn08CPx1bINtBA/s1600/tools2.png)](https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgGpj_BgUXDpUjFBaIU0C5_6GX6H3tm5jqgYQuOg4qIorBQuIIl3cUwr8vKV9uR3WKSY4xYTe4wiRAk-ein0Y5SSWfyhplmTtdJldm7z-rSq1dYRYKI2sWhf0nFWsY7ayn08CPx1bINtBA/s1600/tools2.png)
