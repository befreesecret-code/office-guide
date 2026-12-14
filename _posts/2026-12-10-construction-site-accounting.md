---
title: "건설업 현장별 손익관리"
description: "건설업 회계는 모든 매출·원가·입출금을 현장별로 나누어 기록하고 현장별 손익을 뽑는 것이 핵심입니다. 현장명을 넣는 전표 처리, 현장별 세금계산서, 현장 손익표 예시, 공사진행기준까지 정리합니다."
categories: ["accounting", "industry"]
date: 2026-12-10 10:49:00 +0900
last_modified_at: 2026-12-14 23:01:00 +0900
thumb_text: "건설업"
---
건설업에서 일반 회사의 회계처리와 가장 큰 차이점을 보이는 것이 현장별 관리입니다. 건설업은 여러 현장에 대해 계약을 맺고 공사를 진행하게 됩니다. 회사에서 발생하는 수익, 비용, 입금, 지출 처리는 모두 현장별로 정리가 되어야 하며 현장별 손익계산서를 산출하는 것이 일반적인 건설업 회계 처리입니다.

<picture><source media="(max-width: 640px)" srcset="/assets/uploads/ebook/construction-site-accounting-1-m.png?v=1" width="1240" height="1074"><img src="/assets/uploads/ebook/construction-site-accounting-1.png?v=2" alt="건설업 회계는 현장별로 손익과 내역을 관리한다는 그림. 현장 3곳 예시" width="2800" height="1076" loading="lazy"></picture>

## 전표관리

<div class="je" markdown="1">

**Q.** 햇살아파트 현장의 공사 대금 10,000,000원을 외상으로 청구하였다.

| 계정 | 차변금액 | 대변금액 | 적요 |
|:--|--:|--:|--:|
| 외상매출금 | 10,000,000 |   | 햇살아파트현장 |
| 공사매출 |   | 10,000,000 | 햇살아파트현장 |
| **합계** | **10,000,000** | **10,000,000** |   |

- 외상매출금은 자산계정. 자산의 증가는 차변에 기록
- 공사매출은 수익계정. 수익의 증가는 대변에 기록

</div>

매출 회계처리를 보면 일반 유통·제조 회사가 쓰는 상품매출·제품매출이 아니라 공사매출 계정을 썼습니다. 회사 특성에 따라 건설매출, 용역매출 같은 계정을 쓰기도 합니다. 여기서 중요한 것은 **적요에 현장명을 적었다**는 점입니다.

회사에서 ERP 프로그램을 쓴다면 전표마다 "현장" 또는 "프로젝트" 칸에 현장명만 지정하면, 모든 장부와 보고서에서 현장별로 나누어 볼 수 있습니다. 프로그램을 쓰지 않는 회사라면 엑셀에서 현장마다 시트를 따로 만들어 관리하는 것이 일반적입니다. 매입·입금·지출도 마찬가지입니다.

<div class="je" markdown="1">

**Q.** 중앙도서관 현장 작업자들의 식대 120,000원을 현금으로 지급하였다.

| 계정 | 차변금액 | 대변금액 | 적요 |
|:--|--:|--:|--:|
| 복리후생비 | 120,000 |   | 중앙도서관현장 |
| 현금 |   | 120,000 | 중앙도서관현장 |
| **합계** | **120,000** | **120,000** |   |

- 복리후생비는 비용계정. 비용의 증가는 차변에 기록
- 현금은 자산계정. 자산의 감소는 대변에 기록

</div>

현장에서 쓴 식대도 현장명을 적어 비용을 나눕니다. 현장에서 생긴 비용은 본사 관리비(판매비와관리비)가 아니라 **공사원가**에 들어갑니다. 그래서 ERP에서는 같은 복리후생비라도 원가용 계정과 판관비용 계정을 따로 두고, 현장 비용은 원가용 계정으로 적습니다.

## 현장별 세금계산서

행복물산이라는 거래처에 총 50,000,000원의 매출이 생겨 세금계산서를 발행해야 한다고 해 봅시다. 이 가운데 햇살아파트현장 매출이 30,000,000원, 중앙도서관현장 매출이 20,000,000원이라면, 거래처는 하나지만 50,000,000원짜리 한 장이 아니라 **현장별로 2장**을 발행하고 비고·품목 칸에 현장명을 적는 것이 일반적인 실무입니다. 그래야 나중에 현장별 매출과 입금을 맞춰 볼 수 있습니다.

## 현장별 손익표 만들기

이렇게 모든 전표에 현장명을 붙여 두면 아래처럼 현장별 손익표를 뽑을 수 있습니다.

<div class="tbox stack">
<p class="tbox-title">현장별 손익표 (예시)</p>
<table>
<thead><tr><th>구분</th><th style="text-align: right">합계</th><th style="text-align: right">중앙도서관현장</th><th style="text-align: right">햇살아파트현장</th></tr></thead>
<tbody><tr><td data-label="구분">1. 공사매출</td><td data-label="합계" style="text-align: right">36,500,000</td><td data-label="중앙도서관현장" style="text-align: right">20,000,000</td><td data-label="햇살아파트현장" style="text-align: right">16,500,000</td></tr><tr><td data-label="구분">2. 공사원가</td><td data-label="합계" style="text-align: right">8,950,000</td><td data-label="중앙도서관현장" style="text-align: right">5,280,000</td><td data-label="햇살아파트현장" style="text-align: right">3,670,000</td></tr><tr><td data-label="구분">재료비</td><td data-label="합계" style="text-align: right">5,000,000</td><td data-label="중앙도서관현장" style="text-align: right">3,000,000</td><td data-label="햇살아파트현장" style="text-align: right">2,000,000</td></tr><tr><td data-label="구분">노무비</td><td data-label="합계" style="text-align: right">3,500,000</td><td data-label="중앙도서관현장" style="text-align: right">2,000,000</td><td data-label="햇살아파트현장" style="text-align: right">1,500,000</td></tr><tr><td data-label="구분">현장경비(복리후생비·지급수수료 등)</td><td data-label="합계" style="text-align: right">450,000</td><td data-label="중앙도서관현장" style="text-align: right">280,000</td><td data-label="햇살아파트현장" style="text-align: right">170,000</td></tr><tr><td data-label="구분">3. 현장 이익(1 − 2)</td><td data-label="합계" style="text-align: right">27,550,000</td><td data-label="중앙도서관현장" style="text-align: right">14,720,000</td><td data-label="햇살아파트현장" style="text-align: right">12,830,000</td></tr><tr><td data-label="구분">현장 이익률</td><td data-label="합계" style="text-align: right">75.5%</td><td data-label="중앙도서관현장" style="text-align: right">73.6%</td><td data-label="햇살아파트현장" style="text-align: right">77.8%</td></tr></tbody>
</table></div>

본사 직원 급여·사무실 임차료 같은 본사 관리비는 어느 한 현장의 비용이 아니므로 현장 손익과 따로 봅니다. 회사에 따라 매출 비율 같은 기준으로 각 현장에 나누어 보기도 합니다. 출력물 모양은 회사마다 다르지만, 현장별로 모든 회계 내역을 정리해 최종적으로 각 현장의 손익을 뽑는 것이 건설업 회계의 목표입니다.

## 공사 기간이 결산을 넘길 때 (진행기준)

공사는 몇 달, 몇 년씩 걸리기 때문에 공사가 다 끝난 해에 매출을 한꺼번에 잡으면 해마다 손익이 크게 흔들립니다. 그래서 건설 공사는 보통 **공사가 진행된 비율(진행률)만큼** 매출을 나누어 인식합니다(일반기업회계기준 제16장, 진행기준).

<div class="tbox" markdown="1">

<p class="tbox-title">진행기준 계산 예시</p>

| 항목 | 금액·계산 |
|:--|:--|
| 공사 계약금액 | 100,000,000원 |
| 예상 총공사원가 | 80,000,000원 |
| 올해까지 실제 들어간 원가 | 20,000,000원 |
| 진행률 | 20,000,000 ÷ 80,000,000 = 25% |
| 올해 공사매출 | 100,000,000 × 25% = 25,000,000원 |

</div>

올해 거래처에 청구한 금액이 진행기준 매출보다 많으면 그 차이는 부채(초과청구공사), 적으면 자산(미청구공사)으로 적습니다. 예상 총원가는 공사 중에 자주 바뀌므로 결산 때마다 현장 담당자에게 다시 확인해야 합니다.

## 현장 관리 체크리스트

- 모든 전표에 현장명(또는 현장 코드)을 빠짐없이 넣었는가
- 현장 일용직 인건비는 일용근로소득으로 원천징수했는가([급여](/accounting/accounts/salaries/) 글 참고)
- 세금계산서를 현장별로 나누어 발행·수취했는가
- 현장별 계약금액, 청구액, 입금액, 남은 금액을 따로 관리하는가
