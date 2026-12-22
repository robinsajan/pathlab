import test_secure, unittest
from catalog_import import replace,templates
from official import render
from service import now
import pypdfium2 as pdf

class Catalog(unittest.TestCase):
    def test_dropdown(self):
        c=test_secure.Lab()
        c.setUp()
        c.app.development=True
        test=dict(code='QUAL',name='Fixture',sample='Serum',interval='',unit='',price=10)
        with self.assertRaises(ValueError):
            c.call('technician','catalog',**test,choices=['A','A'])
        c.call('technician','catalog',**test,choices=['A','B'])
        c.order(codes=['QUAL'],results=[''])
        with self.assertRaises(ValueError):
            c.call('technician','save',id=1,results=['C'])
        c.call('technician','save',id=1,results=['B'])
        c.call('technician','catalog',**test,choices=['C','D'])
        saved=c.db.read()['orders'][0]
        self.assertEqual(saved['results'],['B'])
        self.assertEqual(saved['items'][0]['choices'],['A','B'])

    def test_import_and_reports(self):
        c=test_secure.Lab()
        c.setUp()
        c.ready()
        c.call('technician','approve',id=1)
        replace(c.db)
        with self.assertRaises(ValueError):replace(c.db)
        c.app.development=True
        for t in templates():
            with self.subTest(code=t['code']):
                if t['code']=='CBC':
                    c.call('master','catalog',**t,additionalNote='Panel note fixture')
                c.order(codes=[t['code']],results=['1']*len(t['parts']))
                o=c.db.read()['orders'][0]
                self.assertEqual(o['items'][0]['code'],t['code'])
                self.assertNotIn('sourceResults',o['items'][0])
                o.update(approved=now(),report='Fixture',revision=1,verification='fixture',signedBy='Test',qualification='Fixture',development=True,status='Completed')
                with pdf.PdfDocument(render(o)) as doc:
                    text=' '.join(page.get_textpage().get_text_bounded() for page in doc)
                    self.assertIn('End of report',text)
                    if t['code']=='CBC':
                        print('CBC pages',len(doc))
                        labels=['RBC PARAMETERS','Haemoglobin','WBC PARAMETERS','Neutrophils','PLATELET PARAMETERS','PERIPHERIAL SMEAR FINDINGS','E.S.R.','Panel note fixture','End of report']
                        indices=[text.index(label) for label in labels]
                        self.assertEqual(indices,sorted(indices))

if __name__=='__main__':unittest.main()
