# ComandaPro — Agente Local de Impressão Térmica (Wi-Fi, Rede LAN e USB)

Este agente permite **impressão automática e silenciosa** (sem `window.print()`) em impressoras térmicas **Wi-Fi (sem fio)**, **Rede Cabeada (Ethernet/LAN)** (TCP/IP porta 9100 — Epson, Elgin, Bematech, Daruma, Sweda, Tanca, Jetway) e **USB locais**.

## 1. Como descobrir o IP das impressoras Wi-Fi ou de Rede

Você pode descobrir automaticamente todas as impressoras térmicas conectadas ao Wi-Fi ou cabo na rede do restaurante de duas formas:

- **Pelo painel web**: acesse **Impressoras & Fila → Buscar na Rede / Wi-Fi** (com o agente em execução) e clique em **Configurar** ao lado do IP encontrado.
- **Pelo terminal local**:
  ```bash
  cd print-agent
  node agent.js --scan
  ```

> **Dica para impressoras Wi-Fi**: ligue a impressora segurando o botão **FEED** por 3 segundos para emitir o autoteste com o endereço IP atual, conecte-a preferencialmente à rede **2.4 GHz** do restaurante e reserve o IP (DHCP estático) pelo MAC Address no roteador.

## 2. Como executar no computador do restaurante

1. Acesse **Impressoras & Fila** no ComandaPro e copie o comando pronto com o **Token do Agente de Impressão**.
2. No computador conectado ao mesmo Wi-Fi / rede local das impressoras térmicas (Node.js 20+), execute:

```bash
cd print-agent
COMANDAPRO_URL="https://SEU-SERVICO.run.app" \
COMANDAPRO_PRINT_TOKEN="cp_agent_SEU_TOKEN" \
node agent.js
```

## Recursos garantidos

- **Suporte nativo a Wi-Fi e Rede LAN**: timeout dedicado e reconexão rápida automática para acordar impressoras Wi-Fi em modo de economia de energia.
- **Roteamento por setor**: Bar recebe apenas bebidas; Cozinha / Japonês / Petiscos recebem apenas seus respectivos itens.
- **Somente novos itens**: novos pedidos na mesma mesa imprimem apenas o lote novo.
- **Zero perda em desconexão**: se o sinal Wi-Fi oscilar ou a impressora ficar sem papel, o job permanece na fila aguardando e imprime automaticamente ao reconectar, sem duplicidade.
- **Failover**: se a impressora principal falhar, redireciona automaticamente para a impressora reserva configurada no painel.
