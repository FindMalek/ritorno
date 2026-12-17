# Changelog

## [0.7.0](https://github.com/FindMalek/ritorno/compare/v0.6.0...v0.7.0) (2026-12-17)


### Features

* **import:** add inbound webhook ([#465](https://github.com/FindMalek/ritorno/issues/465)) ([b5fe1dc](https://github.com/FindMalek/ritorno/commit/b5fe1dc1a28265edc1f8554dcaa65d2d7f9a84f7))
* **import:** map columns from any pms ([#445](https://github.com/FindMalek/ritorno/issues/445)) ([7860edf](https://github.com/FindMalek/ritorno/commit/7860edffe13079dec6b62a9174324e8040f090b5))
* **inbox:** add conversation model ([#446](https://github.com/FindMalek/ritorno/issues/446)) ([0b58195](https://github.com/FindMalek/ritorno/commit/0b58195a085cab5650f24e3898610bd51fc2bac0))


### Bug Fixes

* **deploy:** worker joins dokploy network ([b298984](https://github.com/FindMalek/ritorno/commit/b2989848d3c6aafca491c1afc064bca0d0a74df0))
* **docs:** cache header on search ([#448](https://github.com/FindMalek/ritorno/issues/448)) ([5678e1c](https://github.com/FindMalek/ritorno/commit/5678e1c8cf55cabcaa9bbec10a4550b713bb2a8a))
* **docs:** lock internal pages ([#441](https://github.com/FindMalek/ritorno/issues/441)) ([9b784b4](https://github.com/FindMalek/ritorno/commit/9b784b44b9cda0f88dd3590239ea8de39cd80038))

## [0.6.0](https://github.com/FindMalek/ritorno/compare/v0.5.0...v0.6.0) (2026-11-27)


### Features

* **campaigns:** duplicate and unschedule campaigns ([#412](https://github.com/FindMalek/ritorno/issues/412)) ([a325f03](https://github.com/FindMalek/ritorno/commit/a325f03d49690e3f51763992a5855f0b694ff645))
* **dashboard:** add guest contact actions ([#407](https://github.com/FindMalek/ritorno/issues/407)) ([3e4ab44](https://github.com/FindMalek/ritorno/commit/3e4ab44f508de54c9ab7b64ee9544c4b650bfef7))
* **offers:** add per language text ([#417](https://github.com/FindMalek/ritorno/issues/417)) ([ffead5f](https://github.com/FindMalek/ritorno/commit/ffead5f5770cd5b17a552c9b0af37e7ff155c065))
* **web:** add public roadmap page ([#425](https://github.com/FindMalek/ritorno/issues/425)) ([a71718c](https://github.com/FindMalek/ritorno/commit/a71718c7a9afff20f0ee9e99b76a6c8ef6d8c794))


### Bug Fixes

* **api:** raise shell read limit ([#424](https://github.com/FindMalek/ritorno/issues/424)) ([ea0c10f](https://github.com/FindMalek/ritorno/commit/ea0c10facaa4f3cc7c5604ba3f606903d3fe93d9))
* **auth:** require invitation id ([#414](https://github.com/FindMalek/ritorno/issues/414)) ([53f652e](https://github.com/FindMalek/ritorno/commit/53f652e5b55772164b508fcd5d503160dc532214))
* **campaigns:** count visits as stays ([#411](https://github.com/FindMalek/ritorno/issues/411)) ([eda5d67](https://github.com/FindMalek/ritorno/commit/eda5d6770af056b7f6e53c441d0e9ed0d2f15523))
* **dashboard:** fix wording and display ([#418](https://github.com/FindMalek/ritorno/issues/418)) ([ad6b50c](https://github.com/FindMalek/ritorno/commit/ad6b50c18a57960ee2504a8ff4c6099b80c1c394))
* **db:** drop fake inbox seed ([#416](https://github.com/FindMalek/ritorno/issues/416)) ([ed9ecc5](https://github.com/FindMalek/ritorno/commit/ed9ecc5ee6e33ab566930e66ae14813d3d9d44cf))
* **guests:** name csv consent channels ([#413](https://github.com/FindMalek/ritorno/issues/413)) ([3467309](https://github.com/FindMalek/ritorno/commit/3467309e9b8daba1a1bdf4ba52e3eec601531d88))
* **i18n:** correct role descriptions ([#422](https://github.com/FindMalek/ritorno/issues/422)) ([9073d07](https://github.com/FindMalek/ritorno/commit/9073d077a8f6aea39150e020b78ec5508a1cdb17))

## [0.5.0](https://github.com/FindMalek/ritorno/compare/v0.4.1...v0.5.0) (2026-11-27)


### Features

* **admin:** add manual billing ([#312](https://github.com/FindMalek/ritorno/issues/312)) ([c2a444c](https://github.com/FindMalek/ritorno/commit/c2a444ce6ed9c8fd75097ce5a28fbd10852d797e))
* **admin:** manage pending invitations ([#406](https://github.com/FindMalek/ritorno/issues/406)) ([57ee967](https://github.com/FindMalek/ritorno/commit/57ee967299c2fb97180548a37bfc94e45e9f9817))
* **auth:** add view-only demo login ([#315](https://github.com/FindMalek/ritorno/issues/315)) ([031bcbb](https://github.com/FindMalek/ritorno/commit/031bcbb425f7e5cd8590cacb868358f807098830))
* **dashboard:** add hotel activity log ([#305](https://github.com/FindMalek/ritorno/issues/305)) ([d4bb9a2](https://github.com/FindMalek/ritorno/commit/d4bb9a21eea4f008f9a540c81b3d482ee07a5d46))
* **dashboard:** add infinite lists ([#306](https://github.com/FindMalek/ritorno/issues/306)) ([b105af7](https://github.com/FindMalek/ritorno/commit/b105af7188b19b986e327992975db2cce7f6f352))
* **dashboard:** add printable qr kit ([#296](https://github.com/FindMalek/ritorno/issues/296)) ([12909ce](https://github.com/FindMalek/ritorno/commit/12909ce788c1f3a687a160b1290e47b02f316b4c))
* **dashboard:** finish onboarding checklist ([#309](https://github.com/FindMalek/ritorno/issues/309)) ([3bad7d3](https://github.com/FindMalek/ritorno/commit/3bad7d3bb4c32e6c6fdcb726344924f8b83f5007))
* **dashboard:** search guests from palette ([#401](https://github.com/FindMalek/ritorno/issues/401)) ([ef25eae](https://github.com/FindMalek/ritorno/commit/ef25eae48793616977b096f78109a7fd3c438f99))
* **dashboard:** track pilot success ([#314](https://github.com/FindMalek/ritorno/issues/314)) ([adc029e](https://github.com/FindMalek/ritorno/commit/adc029ee12ea355754b3e24d03c9228cdf19c063))
* **messaging:** add scan to whatsapp ([#300](https://github.com/FindMalek/ritorno/issues/300)) ([05c6690](https://github.com/FindMalek/ritorno/commit/05c6690a5063e8c19e5005f37f65b04ed34bfa99))
* **qr:** add print-ready kit ([#400](https://github.com/FindMalek/ritorno/issues/400)) ([4be5edb](https://github.com/FindMalek/ritorno/commit/4be5edb3cb1d078074fc6ea454c3a97f7420e3b2))
* **qr:** print short codes ([#394](https://github.com/FindMalek/ritorno/issues/394)) ([4b0ce57](https://github.com/FindMalek/ritorno/commit/4b0ce5726af0d97f40583de4e03c01dd1cac38e0))
* **qr:** rebuild page around printing ([#399](https://github.com/FindMalek/ritorno/issues/399)) ([5105f9d](https://github.com/FindMalek/ritorno/commit/5105f9d18551b804f003eee489095275147ccd34))


### Bug Fixes

* **audit:** hide billing export ([#388](https://github.com/FindMalek/ritorno/issues/388)) ([20fe91f](https://github.com/FindMalek/ritorno/commit/20fe91ff4dbaae7a03e54b5478062a54d0a80507))
* **auth:** let invited owners join ([#311](https://github.com/FindMalek/ritorno/issues/311)) ([980cb01](https://github.com/FindMalek/ritorno/commit/980cb01c5825c8c9bd6c75467ffec470f72215ae))
* **auth:** revoke sessions on reset ([#409](https://github.com/FindMalek/ritorno/issues/409)) ([025b692](https://github.com/FindMalek/ritorno/commit/025b692975e9813f74a6f3e2e16ab610b3ec3e49))
* **capture:** accept international phone numbers ([#398](https://github.com/FindMalek/ritorno/issues/398)) ([080dc28](https://github.com/FindMalek/ritorno/commit/080dc283d956c80eb646a3167c3331a5f166ddd0))
* **capture:** ask departure before survey ([#397](https://github.com/FindMalek/ritorno/issues/397)) ([bf9bd00](https://github.com/FindMalek/ritorno/commit/bf9bd004f035252b1b2518a2ba0d07672bd8b55d))
* **capture:** confirm sign-up before success ([#387](https://github.com/FindMalek/ritorno/issues/387)) ([41bfe42](https://github.com/FindMalek/ritorno/commit/41bfe42f590b126de4a28258993edf0285d1e89c))
* **capture:** limit per hotel wifi ([#389](https://github.com/FindMalek/ritorno/issues/389)) ([823a1f8](https://github.com/FindMalek/ritorno/commit/823a1f8c86e759c77d1056599ed189b255f93357))
* **capture:** show consent before join ([#405](https://github.com/FindMalek/ritorno/issues/405)) ([dcd0977](https://github.com/FindMalek/ritorno/commit/dcd097709061d0c5175d5227ed231d59639c37e3))
* **capture:** show welcome perk code ([#403](https://github.com/FindMalek/ritorno/issues/403)) ([ffe6c42](https://github.com/FindMalek/ritorno/commit/ffe6c42896cf45746545393e43f6cb663ab84bd8))
* **dashboard:** gate pages by role ([#395](https://github.com/FindMalek/ritorno/issues/395)) ([105ef14](https://github.com/FindMalek/ritorno/commit/105ef14c0486a3cce5df088830dd4302c213d487))
* **dashboard:** show viewed hotel team ([#396](https://github.com/FindMalek/ritorno/issues/396)) ([71bcebe](https://github.com/FindMalek/ritorno/commit/71bcebebeccddfbd583f5b89ff0ea17f653790b1))
* **dashboard:** unstick hotel switching ([#349](https://github.com/FindMalek/ritorno/issues/349)) ([70868f5](https://github.com/FindMalek/ritorno/commit/70868f5a847abeebf05f9c4edc7dd1b08f5138b2))
* **docs:** list infrastructure in llms ([#320](https://github.com/FindMalek/ritorno/issues/320)) ([64ef1ff](https://github.com/FindMalek/ritorno/commit/64ef1ff771d2bbcb4a504bdc5b1dcf07732b39c6))
* **guests:** allow editing phone number ([#402](https://github.com/FindMalek/ritorno/issues/402)) ([39ef6ca](https://github.com/FindMalek/ritorno/commit/39ef6ca0178ee57b0f6ea4df45f6f41bbcc90f46))
* **guests:** record returning visits ([#390](https://github.com/FindMalek/ritorno/issues/390)) ([40f9e63](https://github.com/FindMalek/ritorno/commit/40f9e635147dfc6cdce9e649a2274e189683f613))
* **infra:** check every app health ([#297](https://github.com/FindMalek/ritorno/issues/297)) ([8234288](https://github.com/FindMalek/ritorno/commit/82342888af73c88ed5bf68f959440ed13a216ada))
* **messaging:** honor stop without phone ([#391](https://github.com/FindMalek/ritorno/issues/391)) ([32bfd6b](https://github.com/FindMalek/ritorno/commit/32bfd6b7d81bb8a788c2daf62f63e11ee22313a6))
* **messaging:** refund failed deliveries ([#392](https://github.com/FindMalek/ritorno/issues/392)) ([e50d848](https://github.com/FindMalek/ritorno/commit/e50d8483ec93c30e4a81706e994b7870190c3524))
* **offers:** let staff give offers ([#404](https://github.com/FindMalek/ritorno/issues/404)) ([d6ff147](https://github.com/FindMalek/ritorno/commit/d6ff1476f275c2c3a0d82f0af49b62013549e737))
* **qr:** label codes as generated ([#393](https://github.com/FindMalek/ritorno/issues/393)) ([7af5e98](https://github.com/FindMalek/ritorno/commit/7af5e980f23393650913e76781a291cb2fa13323))
* **ui:** final UX QA pass ([#318](https://github.com/FindMalek/ritorno/issues/318)) ([2c511ff](https://github.com/FindMalek/ritorno/commit/2c511ff39cc9bb275e83fd759d75ddffa6c91333))
