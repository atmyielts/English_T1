-- IELTS Writing Task 1 pictures redrawn on 2026-12-23. Several had labels on top of each
-- other, cut-off table headings or very small print. The data is unchanged; the drawing
-- program is scripts/content/ielts-task1-charts.py. The files are already in the private
-- ielts-assets bucket. Old files stay where they are, and each unit keeps its old
-- reference in metadata.previous_storage, so this can be undone.
with redrawn (old_path, new_path, width, height, sha256) as (
values
  ('contentgen/ielts/2026-11-23/schood-lrw-01/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-01/writing-task-1.png', 2230, 1413, 'fd53b975f8304753e3755ecb30c30a67418824154710b80c2c981d719b603d63'),
  ('contentgen/ielts/2026-11-23/schood-lrw-02/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-02/writing-task-1.png', 2230, 1413, '2a1381367f6ad5aeac7f699f119812fd69dcf4d919eb9b46806cc0381d54b478'),
  ('contentgen/ielts/2026-11-23/schood-lrw-03/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-03/writing-task-1.png', 2165, 1413, 'ddf0e72948b4566506c670ca0f8cda2d77205581fc5ba33ee0395d6a214e46fa'),
  ('contentgen/ielts/2026-11-23/schood-lrw-04/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-04/writing-task-1.png', 1993, 998, '964a768a763d273e20ffa8161c64b67658419e16cb21bf81be6f1fbc1f11d552'),
  ('contentgen/ielts/2026-11-23/schood-lrw-05/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-05/writing-task-1.png', 2230, 1413, '67bbfcff745f1648981ae892ff0913cb4422c747cf32aab2baacce19e244503e'),
  ('contentgen/ielts/2026-11-23/schood-lrw-06/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-06/writing-task-1.png', 2700, 1400, '62692155b9750a863d8ef0fe477b84a7b2fb80f6e680ca94b6600d3a115e6313'),
  ('contentgen/ielts/2026-11-23/schood-lrw-07/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-07/writing-task-1.png', 2430, 992, 'f4bb51445862592110fe3bc1cef06534c042437115d4a4e74bd54df205520b67'),
  ('contentgen/ielts/2026-11-23/schood-lrw-08/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-08/writing-task-1.png', 2230, 1413, '96e828321a967fce4cf3e73f2204b5c912588b74ef984473f2c85ce4a438520f'),
  ('contentgen/ielts/2026-11-23/schood-lrw-09/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-09/writing-task-1.png', 1800, 816, 'cc0cb16447cda1a3f1fcea24b24721894bc33a7d40d6db97ddebf586ceaf7e89'),
  ('contentgen/ielts/2026-11-23/schood-lrw-10/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-10/writing-task-1.png', 2230, 1413, '0b3032096d3e953167701cb274dd04e640c4df7bcb3fe034ce05388607909b2e'),
  ('contentgen/ielts/2026-11-23/schood-lrw-11/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-11/writing-task-1.png', 1818, 1413, 'd53eb42f91197cb63b86d14d7f82f06c8efd18df285e8ae464fc0927563d1d30'),
  ('contentgen/ielts/2026-11-23/schood-lrw-12/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-12/writing-task-1.png', 2230, 1413, 'b6f85cc11920baa3e040ccaeec1bbcd7e156b27c522b7ce4dd1fce829e99b35f'),
  ('contentgen/ielts/2026-11-23/schood-lrw-13/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-13/writing-task-1.png', 2620, 1148, '69ee36a6e1db5181bcae1f430aeb2637b1fb2d6d44ea529d63ff37cb7dca1332'),
  ('contentgen/ielts/2026-11-23/schood-lrw-14/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-14/writing-task-1.png', 1896, 1036, '0f15e39e60db9a5cf75f2e7f9f9840e64e497d0dfa51057ab39ce65adaf96e67'),
  ('contentgen/ielts/2026-11-23/schood-lrw-15/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-15/writing-task-1.png', 2230, 1413, 'a7a6921148d9b29dfb5e0bf58d93b4f0553e4a4db2f63ef942904775651645f3'),
  ('contentgen/ielts/2026-11-23/schood-lrw-16/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-16/writing-task-1.png', 2700, 1400, '4f60ce51a3c1742a8fb86a29faeabd9dbc2cb1c8822ae27932bc1ea9aac98cd1'),
  ('contentgen/ielts/2026-11-23/schood-lrw-17/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-17/writing-task-1.png', 2230, 1413, 'f1519d80c8af23b74529a401dc2d17e77ef1045cbd3e38b218ca8ec9a2c81b8f'),
  ('contentgen/ielts/2026-11-23/schood-lrw-18/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-18/writing-task-1.png', 1703, 1413, 'c76c320f00c6c7dfd0a87b712791a96cc4dc6a5aefaf790ffd0ba3bc8585a310'),
  ('contentgen/ielts/2026-11-23/schood-lrw-19/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-19/writing-task-1.png', 2230, 1413, '28875e01a03b49d83bb62d9ebd126d15ce0e6cfaca5e2e351e4f1c92b1749855'),
  ('contentgen/ielts/2026-11-23/schood-lrw-20/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-20/writing-task-1.png', 1800, 924, 'bb85971b112cb5212294d8537c5746057352f46259b311afbfaec32d5fa9bcf7'),
  ('contentgen/ielts/2026-11-23/schood-lrw-21/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-21/writing-task-1.png', 2620, 1078, 'e4aed30e941e0884747256da769ea64aba9e2051bdb6c11f0a74af72917998d2'),
  ('contentgen/ielts/2026-11-23/schood-lrw-22/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-22/writing-task-1.png', 2750, 1610, '289e155011996fa505d6b739f3c09e4cdbd5b1649e97cf5ca115bf38e3b89780'),
  ('contentgen/ielts/2026-11-23/schood-lrw-23/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-23/writing-task-1.png', 2230, 1413, 'cbdd38ab51784573812fdc0f731184c60ca6347f24aac62d7268091f78015291'),
  ('contentgen/ielts/2026-11-23/schood-lrw-24/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-24/writing-task-1.png', 2230, 1413, 'ca77a8dbf3473dbe5d0fabe5030421547ad7e74076916ef21bf3fc3e7629ddbe'),
  ('contentgen/ielts/2026-11-23/schood-lrw-25/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-25/writing-task-1.png', 2038, 1413, 'e9a13cec29b35bf6905c7f5fda06e5a612899739468a80a2688dba48a5e5a170'),
  ('contentgen/ielts/2026-11-23/schood-lrw-26/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-26/writing-task-1.png', 1800, 1148, '11bc654bebbb685244b8d4808a1fa01b0e09c543fa6855d784997963cc221fab'),
  ('contentgen/ielts/2026-11-23/schood-lrw-27/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-27/writing-task-1.png', 2700, 1400, 'fb00fc0762dbfef18914c6fc1b8063613ae2f71630a325bc1cf72ec5988d59ba'),
  ('contentgen/ielts/2026-11-23/schood-lrw-28/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-28/writing-task-1.png', 2230, 1413, '41a8cbefd016f216c521dfbd39beacb16ad1670597ea36a6e713e72c169c26c6'),
  ('contentgen/ielts/2026-11-23/schood-lrw-29/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-29/writing-task-1.png', 2230, 1413, '7cd16f60ac1a2f6bb006f8ba8936cfca7b3426a3caf1099cc7eae3ddb2eb4cb5'),
  ('contentgen/ielts/2026-11-23/schood-lrw-30/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-30/writing-task-1.png', 2430, 1557, '4e1279d7182e2089aef386cfea4aab5bfdc9b8f83b9323bda18e064b1ecfdf3a'),
  ('contentgen/ielts/2026-11-23/schood-lrw-31/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-31/writing-task-1.png', 1900, 1094, '183e10d3981c311c0810475888e3c0128accb0e4b92a0f191375e3a8c3638643'),
  ('contentgen/ielts/2026-11-23/schood-lrw-32/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-32/writing-task-1.png', 2230, 1413, 'e4bd25303fdd706200dfa4b9de565477dae7e3966c7eefe5adc6506c62bf3983'),
  ('contentgen/ielts/2026-11-23/schood-lrw-33/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-33/writing-task-1.png', 2230, 1413, '57e8ffb6f8b85c146b578e49f973d7e7ae578d95758394135df9b330703af7cd'),
  ('contentgen/ielts/2026-11-23/schood-lrw-34/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-34/writing-task-1.png', 2700, 1400, 'dc4f234f30078a0a2da72244958f55b1ca5e7bd87fb3838675eeb1b1bdb9b411'),
  ('contentgen/ielts/2026-11-23/schood-lrw-35/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-35/writing-task-1.png', 2620, 1164, '2d336dab7b2a44544a032afd3e868f9459dd0b62008f6bf58f64a70b6243274b'),
  ('contentgen/ielts/2026-11-23/schood-lrw-36/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-36/writing-task-1.png', 2230, 1413, 'c2805d2dd479375a27a15d7ff5078b978ac9c92016fa064020989b799ad275ca'),
  ('contentgen/ielts/2026-11-23/schood-lrw-37/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-37/writing-task-1.png', 2230, 1413, '8cac6e9c555eb9e7ba72aa318b2a9592c294750de03f2065d845317623f19e5d'),
  ('contentgen/ielts/2026-11-23/schood-lrw-38/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-38/writing-task-1.png', 1800, 924, 'e674fd6bc2a0ed57be326fcabf47adb76f12ae836e1ff6a1a7d7f69cd3658cdd'),
  ('contentgen/ielts/2026-11-23/schood-lrw-39/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-39/writing-task-1.png', 2750, 1610, 'e2ca0afd14f08d3d479f135d07044acaacbc9230ce3fd22f7c1bfc301462bcc5'),
  ('contentgen/ielts/2026-11-23/schood-lrw-40/media/writing-task-1.png', 'contentgen/ielts/2026-12-23/schood-lrw-40/writing-task-1.png', 1693, 1413, '996a99e31196eeb83d9e0c606b7499260bb5b5108cfbc0faa989daca2fa1d093'),
  ('ielts-library/writing/4_test/image.png', 'contentgen/ielts/2026-12-23/library-writing-4/writing-task-1.png', 1800, 816, '40d6829bbf8fefd680e029e8692f9b6d9e86ab8720ffe46652a9dbdd08e76dd8')
)
update public.content_units as unit
set
  data = jsonb_set(unit.data, '{storage}', jsonb_build_object('provider', 'supabase', 'bucket', 'ielts-assets', 'path', redrawn.new_path)),
  metadata = coalesce(unit.metadata, '{}'::jsonb) || jsonb_build_object(
    'previous_storage', unit.data -> 'storage',
    'mime_type', 'image/png',
    'width', redrawn.width,
    'height', redrawn.height,
    'sha256', redrawn.sha256
  )
from redrawn
where unit.type = 'image'
  and unit.data -> 'storage' ->> 'path' = redrawn.old_path;

-- The bars in this chart now start at zero, so its description must say so.
update public.content_units
set data = jsonb_set(data, '{alt}', to_jsonb(replace(data ->> 'alt', 'ranges from 30 to 50', 'ranges from 0 to 50')))
where type = 'image'
  and data -> 'storage' ->> 'path' = 'contentgen/ielts/2026-12-23/schood-lrw-08/writing-task-1.png';
